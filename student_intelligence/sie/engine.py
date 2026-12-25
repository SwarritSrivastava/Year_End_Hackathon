from __future__ import annotations

import threading
from datetime import datetime

from .diagnosis import MIN_DIRECT, diagnose
from .evidence import initial_skill_states
from .knowledge import Knowledge
from .mastery import apply_assessment, calibrate_claims
from .policy import active_objective_limit, decide
from .schemas import (ActivityEvent, AssessmentEvent, Decision, Diagnosis,
                      GoalChange, LearnerState, PlanChange, StudentProfile, TransferRecord,
                      utcnow)
from .store import MemoryStore, Store

MAX_EVENT_IDS = 5000
MAX_PLAN_CHANGES = 100


class NotFound(KeyError):
    pass


class StudentIntelligenceEngine:
    def __init__(self, knowledge: Knowledge, store: Store | None = None):
        self.kn = knowledge
        self.store = store or MemoryStore()
        self._locks: dict[str, threading.Lock] = {}
        self._glock = threading.Lock()

    def _lock(self, sid: str) -> threading.Lock:
        with self._glock:
            return self._locks.setdefault(sid, threading.Lock())

    def _load(self, sid: str) -> LearnerState:
        st = self.store.get(sid)
        if st is None:
            raise NotFound(sid)
        if st.kb_version != self.kn.version:
            self._rebuild(st)
            st.kb_version = self.kn.version
        return st

    def _all_transfers(self, st: LearnerState) -> list[TransferRecord]:
        merged: dict[str, TransferRecord] = {}
        for gc in st.goal_history:
            for t in gc.transfers:
                if t.to_skill not in merged or t.value > merged[t.to_skill].value:
                    merged[t.to_skill] = t
        return list(merged.values())

    def _rebuild(self, st: LearnerState) -> None:
        st.skills = initial_skill_states(st.profile, self.kn, self._all_transfers(st))
        timeline: list[tuple[datetime, int, object]] = []
        for a in st.activity_events:
            timeline.append((a.timestamp, 0, a))
        for e in st.assessment_events:
            timeline.append((e.timestamp, 1, e))
        timeline.sort(key=lambda x: (x[0], x[1]))
        for _, kind, ev in timeline:
            if kind == 0:
                self._apply_activity_to_skills(st, ev)
            else:
                if ev.skill_id in st.skills:
                    apply_assessment(st.skills[ev.skill_id], ev, self.kn.bkt_params(ev.skill_id))

    def _apply_activity_to_skills(self, st: LearnerState, a: ActivityEvent) -> None:
        if a.activity_type in ("module_completed", "resource_completed"):
            for sid in a.skill_ids:
                if sid in st.skills:
                    st.skills[sid].last_module_completed_at = a.timestamp

    def _seen(self, st: LearnerState, event_id: str | None) -> bool:
        if event_id is None:
            return False
        if event_id in st.processed_event_ids:
            return True
        st.processed_event_ids = (st.processed_event_ids + [event_id])[-MAX_EVENT_IDS:]
        return False

    def _refresh_plan(self, st: LearnerState, trigger: str, force: bool = False) -> tuple[Diagnosis, list[Decision], PlanChange | None]:
        calibrate_claims(st.skills, self.kn.bkt_params)
        diag = diagnose(st, self.kn)
        decisions = decide(st, self.kn, diag)
        actions = {d.skill_id: f"{d.action.value}:{d.target_skill_id}" for d in decisions}
        changes = []
        for sid in sorted(set(actions) | set(st.last_actions)):
            old, new = st.last_actions.get(sid), actions.get(sid)
            if old != new:
                changes.append({"skill_id": sid, "from": old, "to": new})
        pc = None
        if changes or force:
            st.plan_version += 1
            pc = PlanChange(plan_version=st.plan_version, trigger=trigger, changes=changes)
            st.plan_changes = (st.plan_changes + [pc])[-MAX_PLAN_CHANGES:]
        st.last_actions = actions
        st.updated_at = utcnow()
        self.store.put(st)
        return diag, decisions, pc

    def _result(self, st: LearnerState, diag: Diagnosis, decisions: list[Decision], pc: PlanChange | None, **extra) -> dict:
        return {
            "student_id": st.student_id,
            "plan_version": st.plan_version,
            "plan_changed": pc is not None,
            "plan_change": pc.model_dump(mode="json") if pc else None,
            "readiness": diag.readiness,
            "next_actions": [d.model_dump(mode="json") for d in decisions[: active_objective_limit(st.profile.constraints.hours_per_week)]
                             if d.action.value != "progress"],
            **extra,
        }

    def upsert_profile(self, profile: StudentProfile, reason: str = "profile_update") -> dict:
        self.kn.goal(profile.goal_id)
        with self._lock(profile.student_id):
            st = self.store.get(profile.student_id)
            if st is None:
                st = LearnerState(student_id=profile.student_id, kb_version=self.kn.version, profile=profile,
                                  goal_history=[GoalChange(from_goal=None, to_goal=profile.goal_id, reason="onboarding")])
                st.skills = initial_skill_states(profile, self.kn)
                diag, dec, pc = self._refresh_plan(st, "onboarding", force=True)
                return self._result(st, diag, dec, pc)
            new_goal = profile.goal_id
            goal_changed = st.profile.goal_id != new_goal
            st.profile = profile.model_copy(update={"goal_id": st.profile.goal_id}, deep=True)
            self._rebuild(st)
            if not goal_changed:
                diag, dec, pc = self._refresh_plan(st, reason)
                return self._result(st, diag, dec, pc)
            self.store.put(st)
        return self.change_goal(profile.student_id, new_goal, reason="profile edit")

    def get_state(self, student_id: str) -> LearnerState:
        return self._load(student_id)

    def delete(self, student_id: str) -> None:
        self.store.delete(student_id)

    def record_assessments(self, events: list[AssessmentEvent]) -> dict:
        if not events:
            raise ValueError("no events")
        sid = events[0].student_id
        if any(e.student_id != sid for e in events):
            raise ValueError("all events in a batch must belong to one student")
        with self._lock(sid):
            st = self._load(sid)
            last_ts = max((e.timestamp for e in st.assessment_events), default=None)
            updates, unknown, dupes = [], [], 0
            need_rebuild = False
            for ev in sorted(events, key=lambda e: e.timestamp):
                if self._seen(st, ev.event_id):
                    dupes += 1
                    continue
                if ev.skill_id not in st.skills:
                    unknown.append(ev.skill_id)
                    continue
                st.assessment_events.append(ev)
                if last_ts is not None and ev.timestamp < last_ts:
                    need_rebuild = True
                    continue
                updates.append(apply_assessment(st.skills[ev.skill_id], ev, self.kn.bkt_params(ev.skill_id)))
                last_ts = ev.timestamp
            if need_rebuild:
                self._rebuild(st)
            diag, dec, pc = self._refresh_plan(st, "assessment_evidence")
            return self._result(st, diag, dec, pc, updates=updates, duplicates_ignored=dupes,
                                unknown_skills=sorted(set(unknown)), rebuilt=need_rebuild)

    def record_activity(self, ev: ActivityEvent) -> dict:
        with self._lock(ev.student_id):
            st = self._load(ev.student_id)
            if self._seen(st, ev.event_id):
                diag, dec, _ = self._refresh_plan(st, "duplicate")
                return self._result(st, diag, dec, None, duplicate=True)
            st.activity_events.append(ev)
            trigger = ev.activity_type
            self._apply_activity_to_skills(st, ev)
            diag, dec, pc = self._refresh_plan(st, trigger)
            return self._result(st, diag, dec, pc)

    def change_goal(self, student_id: str, new_goal_id: str, reason: str = "") -> dict:
        self.kn.goal(new_goal_id)
        with self._lock(student_id):
            st = self._load(student_id)
            old_goal = st.profile.goal_id
            old_req = self.kn.expanded_requirements(old_goal)
            new_req = self.kn.expanded_requirements(new_goal_id)

            transfers: list[TransferRecord] = []
            considered: list[dict] = []
            for to_skill in sorted(new_req):
                tgt = st.skills[to_skill]
                best = None
                for e in self.kn.equiv_to.get(to_skill, []):
                    src = st.skills.get(e.from_skill)
                    row = {"from_skill": e.from_skill, "to_skill": to_skill, "transfer": e.transfer,
                           "current_target_mastery": tgt.p_mastery, "applied": False}
                    if tgt.n_obs + tgt.diagnostic_items > 0:
                        row["reason"] = "target already has its own tested evidence"
                    elif src is None or (src.n_obs + src.diagnostic_items) < MIN_DIRECT:
                        row["reason"] = "source skill lacks tested evidence (claims are never transferred)"
                    else:
                        val = round(e.transfer * src.p_mastery, 4)
                        row["candidate_value"] = val
                        if val <= tgt.p_mastery:
                            row["reason"] = "transferred value would not raise the current estimate"
                        else:
                            row["reason"] = "applied as an unconfirmed prior; a short assessment will confirm it"
                            if best is None or val > best.value:
                                best = TransferRecord(to_skill=to_skill, from_skill=e.from_skill, value=val,
                                                      transfer=e.transfer)
                    considered.append(row)
                if best:
                    transfers.append(best)
                    for row in considered:
                        if row["to_skill"] == to_skill and row["from_skill"] == best.from_skill:
                            row["applied"] = True

            preserved = sorted(s for s in new_req if s in old_req
                               and st.skills[s].n_obs + st.skills[s].diagnostic_items >= MIN_DIRECT)
            st.goal_history.append(GoalChange(from_goal=old_goal, to_goal=new_goal_id, reason=reason, transfers=transfers))
            st.profile.goal_id = new_goal_id
            self._rebuild(st)
            st.last_actions = {}
            diag, dec, pc = self._refresh_plan(st, f"goal_change:{old_goal}->{new_goal_id}", force=True)
            summary = {
                "from_goal": old_goal, "to_goal": new_goal_id,
                "preserved_evidence": preserved,
                "newly_required": sorted(set(new_req) - set(old_req)),
                "no_longer_required": sorted(set(old_req) - set(new_req)),
                "transferred": [t.model_dump() for t in transfers],
                "transfers_considered": considered,
                "note": "All skill evidence and assessment history are kept; only requirements change.",
                "already_demonstrated_for_new_goal": diag.demonstrated,
            }
            return self._result(st, diag, dec, pc, goal_change=summary)

    def diagnosis(self, student_id: str) -> Diagnosis:
        return diagnose(self._load(student_id), self.kn)

    def decisions(self, student_id: str) -> list[Decision]:
        st = self._load(student_id)
        return decide(st, self.kn, diagnose(st, self.kn))

    def mastery_history(self, student_id: str, skill_id: str) -> dict:
        st = self._load(student_id)
        if skill_id not in st.skills:
            raise NotFound(skill_id)
        ss = st.skills[skill_id]
        return {"skill_id": skill_id, "name": self.kn.skill_name(skill_id), "trace": ss.mastery_trace,
                "n_obs": ss.n_obs, "n_correct": ss.n_correct, "confidence": ss.confidence,
                "prior_evidence": [e.model_dump() for e in ss.prior_evidence],
                "misconceptions": ss.misconceptions}

    def reload_knowledge(self, kn: Knowledge) -> int:
        self.kn = kn
        n = 0
        for sid in self.store.list_ids():
            with self._lock(sid):
                st = self.store.get(sid)
                if st is None:
                    continue
                self._rebuild(st)
                st.kb_version = kn.version
                self._refresh_plan(st, f"kb_reload:{kn.version}")
                n += 1
        return n
