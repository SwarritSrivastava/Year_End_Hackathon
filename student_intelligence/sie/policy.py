from __future__ import annotations

from collections import Counter

from .diagnosis import NEEDS_ASSESSMENT, observed_accuracy
from .knowledge import Knowledge
from .schemas import INTERVENTION_FOR_ACTION, Action, Decision, Diagnosis, LearnerState, SkillGap, SkillState

FOUNDATION_BELOW = 0.40
PREREQ_OK = 0.60
STRUGGLING_BELOW = 0.50
REASSESS_MARGIN = 0.10
STUCK_MIN_OBS = 8
STUCK_MAX_GAIN = 0.08
PLATEAU_WINDOW = 4
REPEAT_TAG_MIN = 2
CONSECUTIVE_ERRORS = 3


def _pct(x: float) -> str:
    return f"{x:.0%}"


def _features(ss: SkillState) -> dict:
    recent5 = ss.recent[-5:]
    trace = ss.mastery_trace
    trend = (trace[-1] - trace[-6]) if len(trace) >= 6 else (trace[-1] - trace[0] if trace else 0.0)
    tags = Counter(ss.recent_misconceptions)
    top_tag, top_count = (tags.most_common(1)[0] if tags else (None, 0))
    consecutive = 0
    for r in reversed(ss.recent):
        if r:
            break
        consecutive += 1
    smoothed = sum(trace[-3:]) / len(trace[-3:]) if trace else ss.p_mastery
    if len(trace) >= 2 * PLATEAU_WINDOW:
        a, b = trace[-PLATEAU_WINDOW:], trace[-2 * PLATEAU_WINDOW:-PLATEAU_WINDOW]
        plateau_gain = sum(a) / len(a) - sum(b) / len(b)
    else:
        plateau_gain = None
    return {
        "recent_correct": sum(recent5), "recent_n": len(recent5),
        "trend": round(trend, 4),
        "top_misconception": top_tag, "top_misconception_count": top_count,
        "consecutive_errors": consecutive,
        "smoothed_mastery": round(smoothed, 4),
        "plateau_gain": None if plateau_gain is None else round(plateau_gain, 4),
        "attempts_per_item": round(ss.total_attempts / ss.n_obs, 2) if ss.n_obs else 0.0,
        "fast_wrong": ss.fast_wrong, "slow_correct": ss.slow_correct,
    }


def _weak_prereqs(sid: str, state: LearnerState, kn: Knowledge) -> list[tuple[str, float, bool]]:
    out = []
    for p in kn.prereqs.get(sid, []):
        ps = state.skills[p]
        if ps.p_mastery < PREREQ_OK:
            out.append((p, ps.p_mastery, (ps.n_obs + ps.diagnostic_items) > 0))
    return sorted(out, key=lambda x: (x[1], x[0]))


def decide_for_skill(g: SkillGap, state: LearnerState, kn: Knowledge) -> Decision:
    ss = state.skills[g.skill_id]
    f = _features(ss)
    name = g.name
    ev = {"mastery": g.mastery, "required": g.required_level, "status": g.status,
          "confidence": g.confidence, "n_obs": ss.n_obs, **f}

    def make(action: Action, codes: list[str], text: str, target: str | None = None, change=False) -> Decision:
        notes = []
        if f["fast_wrong"] >= 2:
            codes = codes + ["fast_wrong_answers"]
            notes.append(f"{f['fast_wrong']} wrong answers were much faster than expected (possible guessing).")
        if f["slow_correct"] >= 2 and action in (Action.REASSESS, Action.PROGRESS):
            codes = codes + ["slow_correct_answers"]
            notes.append("Some correct answers took much longer than expected; fluency practice may help.")
        return Decision(skill_id=g.skill_id, target_skill_id=target or g.skill_id, action=action,
                        intervention=INTERVENTION_FOR_ACTION[action], reason_codes=codes,
                        explanation=" ".join([text] + notes), evidence=ev, change_resource=change)

    if g.status == "demonstrated":
        unlocked = sorted(d for d in kn.dependents.get(g.skill_id, []))
        return make(Action.PROGRESS, ["mastery_demonstrated"],
                    f"{name}: estimated mastery {_pct(g.mastery)} meets the required {_pct(g.required_level)}, "
                    f"with {_pct(observed_accuracy(ss) or 0)} accuracy on recent items ({ss.n_obs + ss.diagnostic_items} tested in total). No further content is needed; "
                    f"dependent skills can unlock." + (f" Unlocks: {', '.join(kn.skill_name(u) for u in unlocked)}." if unlocked else ""))
    if g.status in NEEDS_ASSESSMENT:
        why = {
            "not_assessed": "there is no evidence yet",
            "claimed_unverified": f"it is only self-declared ({_pct(ss.claimed_level or 0)})",
            "transferred_unconfirmed": f"the estimate was carried over from {kn.skill_name(ss.transferred_from or '')} and is not yet confirmed",
            "likely_met_low_evidence": f"the estimate ({_pct(g.mastery)}) looks sufficient but needs confirmation "
                                       f"({ss.n_obs + ss.diagnostic_items} tested item(s); mastery also requires recent accuracy "
                                       f"of at least {_pct(g.required_level)})",
        }[g.status]
        return make(Action.ASSESS, [f"needs_assessment:{g.status}"],
                    f"{name}: a short diagnostic is needed because {why}.")
    if ss.last_module_completed_at and (ss.last_assessed_at is None or ss.last_module_completed_at > ss.last_assessed_at):
        return make(Action.REASSESS, ["module_completed_not_assessed"],
                    f"{name}: a learning module was completed since the last check. Completion is not mastery, "
                    f"so a short reassessment will confirm progress (current estimate {_pct(g.mastery)} vs required {_pct(g.required_level)}).")
    struggling = g.mastery < STRUGGLING_BELOW or f["top_misconception_count"] >= REPEAT_TAG_MIN \
        or f["consecutive_errors"] >= CONSECUTIVE_ERRORS
    if struggling:
        weak = _weak_prereqs(g.skill_id, state, kn)
        if weak:
            p, pm, tested = weak[0]
            if not tested:
                return make(Action.ASSESS, ["prerequisite_unassessed"],
                            f"{name} is not improving yet and its prerequisite {kn.skill_name(p)} has never been tested. "
                            f"Check {kn.skill_name(p)} first.", target=p)
            return make(Action.PREREQUISITE_REVISION, ["struggling", "weak_prerequisite"],
                        f"{name} is at {_pct(g.mastery)} and the prerequisite {kn.skill_name(p)} is only {_pct(pm)}. "
                        f"Strengthening {kn.skill_name(p)} first should make {name} practice effective.", target=p)
    if f["top_misconception_count"] >= REPEAT_TAG_MIN:
        return make(Action.REVISION, ["repeated_misconception"],
                    f"{name}: the same mistake '{f['top_misconception']}' appeared {f['top_misconception_count']} times "
                    f"recently. Targeted revision of that concept, then a few focused exercises.")
    if f["consecutive_errors"] >= CONSECUTIVE_ERRORS:
        return make(Action.REVISION, ["consecutive_errors"],
                    f"{name}: the last {f['consecutive_errors']} answers were wrong. Revise the concept before more practice.")
    if (ss.n_obs >= STUCK_MIN_OBS and f["plateau_gain"] is not None and f["plateau_gain"] <= STUCK_MAX_GAIN
            and f["smoothed_mastery"] < g.required_level - REASSESS_MARGIN):
        return make(Action.ALTERNATE_RESOURCE, ["no_progress_after_practice"],
                    f"{name}: {ss.n_obs} practice items without measurable gain (hovering around {_pct(f['smoothed_mastery'])}). "
                    f"Switch to a different resource or format rather than repeating the same material.", change=True)
    if g.mastery < FOUNDATION_BELOW:
        return make(Action.FOUNDATION, ["low_mastery"],
                    f"{name}: estimated mastery {_pct(g.mastery)} is well below the required {_pct(g.required_level)}. "
                    f"Start with foundational material plus easy exercises.")
    if f["smoothed_mastery"] >= g.required_level - REASSESS_MARGIN and (f["trend"] > 0 or (f["recent_n"] and f["recent_correct"] / f["recent_n"] >= 0.8)):
        return make(Action.REASSESS, ["near_threshold_improving"],
                    f"{name}: at {_pct(g.mastery)} and improving (required {_pct(g.required_level)}). "
                    f"A reassessment can confirm mastery and unlock the next objective.")
    return make(Action.PRACTICE, ["below_required"],
                f"{name}: {_pct(g.mastery)} against a required {_pct(g.required_level)}. Continue active practice"
                + (f" ({f['recent_correct']}/{f['recent_n']} of the last answers correct)." if f["recent_n"]
                   else " (no practice answers recorded yet)."))


def priority(g: SkillGap, d: Decision, state: LearnerState, kn: Knowledge, req_ids: set[str]) -> float:
    if d.action == Action.PROGRESS:
        return 0.0
    prereq_ready = all(state.skills[p].p_mastery >= PREREQ_OK for p in kn.prereqs.get(g.skill_id, []))
    gap_term = max(g.gap, 0.15)
    score = g.importance * gap_term * (1.0 if prereq_ready else 0.35)
    if d.action == Action.ASSESS:
        score += 0.20
    if d.action == Action.PREREQUISITE_REVISION:
        score += 0.15
    n_dependents = sum(1 for x in kn.dependents.get(g.skill_id, []) if x in req_ids)
    score += 0.05 * n_dependents
    return round(score, 4)


def decide(state: LearnerState, kn: Knowledge, diag: Diagnosis) -> list[Decision]:
    req_ids = {g.skill_id for g in diag.gaps}
    out = []
    for g in diag.gaps:
        d = decide_for_skill(g, state, kn)
        d.priority = priority(g, d, state, kn, req_ids)
        out.append(d)
    out.sort(key=lambda d: (-d.priority, d.skill_id))
    return out


def active_objective_limit(hours_per_week: float) -> int:
    return max(1, min(3, round(hours_per_week / 4)))
