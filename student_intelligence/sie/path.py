from __future__ import annotations

import json
import os
import threading
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Literal, Optional

from pydantic import BaseModel, Field

from .engine import StudentIntelligenceEngine
from .knowledge import Knowledge
from .policy import PREREQ_OK, active_objective_limit
from .schedule import ResourceRef, Schedule, build_schedule, mastery_drops
from .schemas import AssessmentEvent, StudentProfile, utcnow

ROOT = Path(__file__).resolve().parents[2]
SEED_DIR = Path(os.getenv("SEED_DIR", str(ROOT / "seed_data")))
CHECK_MINUTES = 30
PRACTICE_MINUTES = 15
KC_MINUTES = 45
TOPIC_LIMIT = {"foundation": None, "practice": 6, "alternate_resource": 3, "revision": 3, "prerequisite_revision": 3}
REVISION = {"revision", "prerequisite_revision"}
CHECKS = {"assess", "reassess"}
LABEL = {"assess": "Level check", "reassess": "Level re-check", "foundation": "Foundation", "revision": "Revision",
         "prerequisite_revision": "Revision", "practice": "Practice", "alternate_resource": "New resource"}
SOURCE_LABEL = {"diagnostic_aggregate": "diagnostic test", "self_declared": "self-rating (not tested yet)",
                "transferred": "carried over from a related skill", "default_prior": "no evidence yet",
                "assessment_events": "test and practice answers"}


class PathRequest(BaseModel):
    profile: StudentProfile
    assessment_events: list[AssessmentEvent] = Field(default_factory=list)


class Why(BaseModel):
    summary: str
    reason_codes: list[str] = Field(default_factory=list)
    evidence_source: str = ""
    evidence_detail: str = ""
    evidence_strength: Literal["strong", "medium", "weak"] = "weak"


class Topic(BaseModel):
    title: str
    minutes: int
    topic_id: Optional[str] = None


class StudyItem(BaseModel):
    item_id: str
    skill_id: str
    skill_name: str
    action: str
    label: str
    kind: Literal["new", "revision"]
    topics: list[Topic]
    hours: float
    priority: float
    why: Why
    resources: list[ResourceRef] = Field(default_factory=list)


class PathStep(BaseModel):
    order: int
    skill_id: str
    name: str
    description: str
    status: Literal["done", "now", "next", "later"]
    mastery: float
    required_level: float
    gap: float
    foundation: bool
    prerequisites: list[str]
    waiting_for: list[str]
    unlocks: list[str]
    topics: list[Topic]
    resources: list[ResourceRef]
    why: Why


class Plan(BaseModel):
    student_id: str
    goal_id: str
    goal_name: str
    kb_version: str
    readiness: float
    hours_per_week: float
    total_hours: float
    weeks_needed: Optional[int]
    path: list[PathStep]
    self_study: list[StudyItem]
    mastery: dict[str, float]


class PlanVersion(BaseModel):
    version: int
    created_at: datetime = Field(default_factory=utcnow)
    trigger: str
    plan: Plan
    diff: Optional[dict] = None


class NotFound(KeyError):
    pass


class Library:
    def __init__(self, seed_dir: str | Path = SEED_DIR):
        root = Path(seed_dir)

        def read(name: str) -> dict:
            return json.loads((root / name).read_text(encoding="utf-8"))

        self.lessons = {sid: [Topic(title=t["title"], minutes=t["minutes"] + PRACTICE_MINUTES, topic_id=t["topic_id"])
                              for t in topics] for sid, topics in read("lessons.json")["topics"].items()}
        self.concepts = {s["skill_id"]: [Topic(title=k["name"], minutes=KC_MINUTES) for k in s["kcs"]]
                         for s in read("mastery/skills.json")["skills"]}
        self.resources = read("resources.json")["resources"]
        self.goals = read("goals.json")["goals"]

    def topics(self, skill_id: str, name: str) -> list[Topic]:
        return self.lessons.get(skill_id) or self.concepts.get(skill_id) or [Topic(title=f"{name} basics", minutes=KC_MINUTES)]

    def pick(self, skill_id: str, action: str | None = None, n: int = 2) -> list[ResourceRef]:
        level = {"foundation": "beginner", "prerequisite_revision": "beginner"}.get(action or "")
        kind = {"practice": "practice", "alternate_resource": "video"}.get(action or "")
        fits = [r for r in self.resources if r["skills"].get(skill_id, 0) >= 0.5]
        fits.sort(key=lambda r: (r["kind"] != kind if kind else False, r["level"] != level if level else False,
                                 -r["skills"][skill_id], r["resource_id"]))
        return [ResourceRef(**{k: r[k] for k in ResourceRef.model_fields if k in r}) for r in fits[:n]]


def _strength(confidence: float) -> str:
    return "strong" if confidence >= 0.6 else "medium" if confidence >= 0.3 else "weak"


def _why(state, skill_id: str, summary: str, codes: list[str]) -> Why:
    ss = state.skills[skill_id]
    if ss.n_obs:
        source, detail = "assessment_events", f"{ss.n_correct} of {ss.n_obs} answers right"
    else:
        best = max((r for r in ss.prior_evidence if r.source != "default_prior"), key=lambda r: r.weight, default=None)
        source, detail = (best.source, best.detail) if best else ("default_prior", "not tested yet")
    return Why(summary=summary, reason_codes=codes, evidence_source=SOURCE_LABEL.get(source, source), evidence_detail=detail,
               evidence_strength=_strength(ss.confidence))


def _order(skills: list[str], prereqs: dict[str, list[str]], priority: dict[str, float]) -> list[str]:
    placed: list[str] = []
    left = set(skills)
    while left:
        ready = [s for s in left if not any(p in left for p in prereqs.get(s, []))]
        pick = min(ready, key=lambda s: (-priority.get(s, 0.0), s))
        placed.append(pick)
        left.remove(pick)
    return placed


def _plain(name: str, text: str) -> str:
    text = text[len(name) + 2:] if text.startswith(f"{name}: ") else text
    return text[:1].upper() + text[1:]


def build_engine(kn: Knowledge, req: PathRequest) -> StudentIntelligenceEngine:
    engine = StudentIntelligenceEngine(kn)
    engine.upsert_profile(req.profile)
    if req.assessment_events:
        engine.record_assessments(req.assessment_events)
    return engine


def build_plan(kn: Knowledge, lib: Library, req: PathRequest) -> Plan:
    sid = req.profile.student_id
    engine = build_engine(kn, req)
    state = engine.get_state(sid)
    diag = engine.diagnosis(sid)
    decisions = engine.decisions(sid)
    gaps = {g.skill_id: g for g in diag.gaps}
    by_skill = {d.skill_id: d for d in decisions}
    hours = req.profile.constraints.hours_per_week

    order = _order(list(gaps), kn.prereqs, {d.skill_id: d.priority for d in decisions})
    rank = {s: i for i, s in enumerate(order)}
    done = {s for s, g in gaps.items() if g.status == "demonstrated"}
    slots = active_objective_limit(hours)
    path: list[PathStep] = []
    active = 0
    for i, skill in enumerate(order, 1):
        g, d = gaps[skill], by_skill[skill]
        waiting = [p for p in kn.prereqs.get(skill, []) if p in gaps and p not in done and state.skills[p].p_mastery < PREREQ_OK]
        if skill in done:
            status = "done"
        elif waiting:
            status = "later"
        elif active < slots:
            status, active = "now", active + 1
        else:
            status = "next"
        summary = _plain(g.name, d.explanation)
        if g.implicit:
            summary = f"Needed before {', '.join(kn.skill_name(s) for s in g.required_by)}. {summary}"
        path.append(PathStep(
            order=i, skill_id=skill, name=g.name, description=kn.skills[skill].description, status=status,
            mastery=g.mastery, required_level=g.required_level, gap=g.gap, foundation=g.implicit,
            prerequisites=[kn.skill_name(p) for p in kn.prereqs.get(skill, [])],
            waiting_for=[kn.skill_name(p) for p in waiting],
            unlocks=[kn.skill_name(s) for s in sorted(kn.dependents.get(skill, [])) if s in gaps],
            topics=lib.topics(skill, g.name), resources=lib.pick(skill, n=4), why=_why(state, skill, summary, d.reason_codes)))

    items: dict[str, StudyItem] = {}
    own = {d.skill_id for d in decisions if d.target_skill_id == d.skill_id and d.action.value != "progress"}
    for d in decisions:
        action, target = d.action.value, d.target_skill_id
        if action == "progress" or f"{action}:{target}" in items or (d.skill_id != target and target in own):
            continue
        name = kn.skill_name(target)
        if action in CHECKS:
            topics = [Topic(title="Short level check", minutes=CHECK_MINUTES)]
        else:
            topics = lib.topics(target, name)[:TOPIC_LIMIT[action]]
        items[f"{action}:{target}"] = StudyItem(
            item_id=f"{action}:{target}", skill_id=target, skill_name=name, action=action, label=LABEL[action],
            kind="revision" if action in REVISION else "new", topics=topics,
            hours=round(sum(t.minutes for t in topics) / 60, 2), priority=d.priority,
            why=_why(state, target, _plain(name, d.explanation), d.reason_codes), resources=lib.pick(target, action))
    study = sorted(items.values(), key=lambda it: (it.action not in CHECKS, rank[it.skill_id], -it.priority, it.item_id))
    total = round(sum(t.minutes for step in path if step.status != "done" for t in step.topics) / 60, 1)
    return Plan(student_id=sid, goal_id=diag.goal_id, goal_name=diag.goal_name, kb_version=kn.version, readiness=diag.readiness,
                hours_per_week=hours, total_hours=total, weeks_needed=max(1, -int(-total // hours)) if hours > 0 and total else None,
                path=path, self_study=study, mastery={s: round(g.mastery, 3) for s, g in gaps.items()})


def plan_diff(old: Plan, new: Plan) -> dict:
    names = {s.skill_id: s.name for s in [*old.path, *new.path]}
    before, after = {s.skill_id: s for s in old.path}, {s.skill_id: s for s in new.path}
    mastery = {s: [old.mastery.get(s), new.mastery.get(s)] for s in sorted(set(old.mastery) | set(new.mastery))
               if abs((old.mastery.get(s) or 0) - (new.mastery.get(s) or 0)) >= 0.01}
    added = [{"skill_id": s, "name": names[s], "reason": after[s].why.summary} for s in after if s not in before]
    removed = [{"skill_id": s, "name": names[s], "reason": "Your goal no longer needs it."} for s in before if s not in after]
    moved = [{"skill_id": s, "name": names[s], "from": before[s].status, "to": after[s].status}
             for s in after if s in before and before[s].status != after[s].status]
    a, b = {i.item_id: i for i in old.self_study}, {i.item_id: i for i in new.self_study}
    label = lambda i: f"{i.label}: {i.skill_name}"
    study = {
        "added": [{"item_id": k, "label": label(b[k]), "hours": b[k].hours, "reason": b[k].why.summary} for k in b if k not in a],
        "removed": [{"item_id": k, "label": label(a[k]), "hours": a[k].hours,
                     "reason": "Your latest results changed the next step."}
                    for k in a if k not in b],
    }
    reasons = []
    for s, (x, y) in mastery.items():
        if x is not None and y is not None:
            reasons.append(f"{names[s]}: your level went {'up' if y > x else 'down'} from {x:.0%} to {y:.0%}.")
    reasons += [f"{x['name']} joined your path." for x in added]
    reasons += [f"{x['name']} left your path. {x['reason']}" for x in removed]
    status_text = {"done": "is done", "now": "is now in focus", "next": "comes next", "later": "waits for an earlier skill"}
    reasons += [f"{x['name']} {status_text[x['to']]}." for x in moved]
    reasons += [f"{x['label']} added ({x['hours']:g} h). {x['reason']}" for x in study["added"]]
    reasons += [f"{x['label']} removed. {x['reason']}" for x in study["removed"]]
    hours = [old.hours_per_week, new.hours_per_week]
    if hours[0] != hours[1]:
        reasons.append(f"Study time changed from {hours[0]:g} to {hours[1]:g} hours a week.")
    return {"readiness": [old.readiness, new.readiness], "mastery": mastery, "skills": {"added": added, "removed": removed, "moved": moved},
            "self_study": study, "total_hours": [old.total_hours, new.total_hours], "hours_per_week": hours, "reasons": reasons,
            "unchanged": not (reasons or old.goal_id != new.goal_id)}


class PathService:
    def __init__(self, kn: Knowledge | None = None, lib: Library | None = None, store_dir: str | Path | None = None):
        self.kn = kn or Knowledge.from_seed(SEED_DIR)
        self.lib = lib or Library(SEED_DIR)
        self.store_dir = Path(store_dir) if store_dir else None
        self._data: dict[str, dict] = {}
        self._lock = threading.RLock()
        if self.store_dir:
            self.store_dir.mkdir(parents=True, exist_ok=True)

    def _file(self, sid: str) -> Path:
        return self.store_dir / f"{''.join(ch for ch in sid if ch.isalnum() or ch in '-_')}.json"

    def _get(self, sid: str) -> dict:
        with self._lock:
            if sid not in self._data and self.store_dir and self._file(sid).exists():
                raw = json.loads(self._file(sid).read_text(encoding="utf-8"))
                self._data[sid] = {"request": PathRequest.model_validate(raw["request"]),
                                   "versions": [PlanVersion.model_validate(v) for v in raw["versions"]]}
            if sid not in self._data:
                raise NotFound(sid)
            return self._data[sid]

    def _commit(self, req: PathRequest, plan: Plan, trigger: str) -> PlanVersion:
        sid = req.profile.student_id
        with self._lock:
            try:
                d = self._get(sid)
            except NotFound:
                d = self._data[sid] = {"request": req, "versions": []}
            prev = d["versions"][-1] if d["versions"] else None
            v = PlanVersion(version=prev.version + 1 if prev else 1, trigger=trigger, plan=plan,
                            diff=plan_diff(prev.plan, plan) if prev else None)
            d["request"] = req
            d["versions"].append(v)
            if self.store_dir:
                tmp = self._file(sid).with_suffix(".tmp")
                tmp.write_text(json.dumps({"request": req.model_dump(mode="json"),
                                           "versions": [x.model_dump(mode="json") for x in d["versions"]]}), encoding="utf-8")
                tmp.replace(self._file(sid))
            return v

    def generate(self, req: PathRequest, trigger: str = "generate") -> PlanVersion:
        return self._commit(req, build_plan(self.kn, self.lib, req), trigger)

    def latest(self, sid: str) -> PlanVersion:
        return self._get(sid)["versions"][-1]

    def versions(self, sid: str) -> list[PlanVersion]:
        return list(self._get(sid)["versions"])

    def _with_events(self, sid: str, events: list[AssessmentEvent]) -> PathRequest:
        req = self._get(sid)["request"].model_copy(deep=True)
        req.assessment_events += events
        return req

    def adapt(self, sid: str, events: list[AssessmentEvent], trigger: str) -> PlanVersion:
        with self._lock:
            return self.generate(self._with_events(sid, events), trigger)

    def what_if(self, sid: str, preset: str) -> dict:
        events = self.preset_events(sid, preset)
        plan = build_plan(self.kn, self.lib, self._with_events(sid, events))
        return {"diff": plan_diff(self.latest(sid).plan, plan), "plan": plan.model_dump(mode="json"),
                "events": [e.model_dump(mode="json") for e in events]}

    def preset_events(self, sid: str, kind: str) -> list[AssessmentEvent]:
        plan = self.latest(sid).plan
        weakest = sorted((s for s in plan.path if s.status != "done"), key=lambda s: (-s.gap, s.skill_id))[:2]
        patterns = ["1111111110", "1111111100"] if kind == "strong" else ["1100000000", "1100000000"]
        t0 = datetime.now(timezone.utc).replace(microsecond=0)
        return [AssessmentEvent(student_id=sid, question_id=f"PRESET-{s.skill_id}-{i}", skill_id=s.skill_id, correct=ch == "1",
                                source="quiz", timestamp=t0 + timedelta(minutes=i))
                for s, pattern in zip(weakest, patterns) for i, ch in enumerate(pattern)]

    def schedule(self, sid: str, start: date, days: int, study_days: int) -> Schedule:
        plan = self.latest(sid).plan
        state = build_engine(self.kn, self._get(sid)["request"]).get_state(sid)
        return build_schedule(plan, start, days, study_days, mastery_drops(state, [i.skill_id for i in plan.self_study]))

    def progress(self, sid: str) -> dict:
        req = self._get(sid)["request"]
        engine = build_engine(self.kn, req)
        state, diag = engine.get_state(sid), engine.diagnosis(sid)
        skills = []
        for g in diag.gaps:
            why = _why(state, g.skill_id, "", [])
            skills.append({"skill_id": g.skill_id, "name": g.name, "mastery": round(g.mastery, 3), "required_level": g.required_level,
                           "status": g.status, "confidence": round(g.confidence, 3), "evidence_source": why.evidence_source,
                           "evidence_strength": why.evidence_strength,
                           "trend": [round(x, 3) for x in state.skills[g.skill_id].mastery_trace[-12:]]})
        skills.sort(key=lambda s: (s["mastery"] - s["required_level"], s["skill_id"]))
        tests = [{"date": None, "source": "diagnostic", "skill_id": d.skill_id, "name": self.kn.skill_name(d.skill_id),
                  "n": d.n_items, "correct": round(d.score * d.n_items)} for d in req.profile.diagnostic_scores]
        rows: dict[tuple, dict] = {}
        for e in req.assessment_events:
            key = (e.timestamp.date().isoformat(), e.source, e.skill_id)
            row = rows.setdefault(key, {"date": key[0], "source": e.source, "skill_id": e.skill_id,
                                        "name": self.kn.skill_name(e.skill_id), "n": 0, "correct": 0})
            row["n"] += 1
            row["correct"] += int(e.correct)
        return {"student_id": sid, "goal_id": diag.goal_id, "goal_name": diag.goal_name, "readiness": round(diag.readiness, 4),
                "readiness_history": [{"version": v.version, "created_at": v.created_at.isoformat(), "trigger": v.trigger,
                                       "readiness": v.plan.readiness} for v in self.versions(sid)],
                "skills": skills, "tests": tests + sorted(rows.values(), key=lambda t: (t["date"], t["skill_id"]))}

    def student_ids(self) -> list[str]:
        with self._lock:
            ids = set(self._data)
            if self.store_dir:
                ids |= {p.stem for p in self.store_dir.glob("*.json")}
            return sorted(ids)

    def remove(self, sid: str) -> None:
        with self._lock:
            if self.store_dir:
                self._file(sid).unlink(missing_ok=True)
            self._data.pop(sid, None)

    def reset(self) -> int:
        with self._lock:
            files = list(self.store_dir.glob("*.json")) if self.store_dir else []
            for f in files:
                f.unlink()
            self._data.clear()
            return len(files)
