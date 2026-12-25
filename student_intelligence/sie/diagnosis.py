from __future__ import annotations

from .knowledge import Knowledge
from .schemas import Diagnosis, LearnerState, SkillGap, SkillState

MIN_DIRECT = 5
RECENT_FOR_ACCURACY = 5
WEAK_GAP = 0.30
NEEDS_ASSESSMENT = {"not_assessed", "claimed_unverified", "transferred_unconfirmed", "likely_met_low_evidence"}


def observed_accuracy(ss: SkillState) -> float | None:
    recent = ss.recent[-RECENT_FOR_ACCURACY:]
    if len(recent) >= RECENT_FOR_ACCURACY:
        return sum(recent) / len(recent)
    n_diag = ss.diagnostic_items if ss.diagnostic_accuracy is not None else 0
    n = len(recent) + n_diag
    if n == 0:
        return None
    return (sum(recent) + (ss.diagnostic_accuracy or 0) * n_diag) / n


def classify(ss: SkillState, required: float) -> str:
    direct = ss.n_obs + ss.diagnostic_items
    if ss.transferred_from and ss.n_obs == 0:
        return "transferred_unconfirmed"
    if direct == 0:
        if ss.claimed_level is not None:
            return "claimed_unverified"
        return "not_assessed"
    if ss.p_mastery >= required:
        acc = observed_accuracy(ss)
        if direct >= MIN_DIRECT and acc is not None and acc >= required:
            return "demonstrated"
        return "likely_met_low_evidence"
    return "weak" if (required - ss.p_mastery) > WEAK_GAP else "developing"


def readiness(gaps: list[SkillGap]) -> float:
    explicit = [g for g in gaps if not g.implicit]
    den = sum(g.importance for g in explicit) or 1.0
    num = sum(g.importance * min(1.0, g.mastery / g.required_level if g.required_level else 1.0)
              for g in explicit)
    return round(num / den, 4)


def alignment_flags(state: LearnerState, gaps: list[SkillGap], ready: float) -> list[dict]:
    flags: list[dict] = []
    for sid, claim in state.profile.self_declared_skills.items():
        ss = state.skills.get(sid)
        if ss is None or (ss.n_obs + ss.diagnostic_items) < MIN_DIRECT:
            continue
        if claim - ss.p_mastery >= 0.3:
            flags.append({"type": "claim_vs_evidence", "skill_id": sid, "claimed": claim,
                          "assessed": ss.p_mastery,
                          "message": f"Self-rated {claim:.0%} but tested mastery is {ss.p_mastery:.0%}."})
    for g in gaps:
        if g.status == "weak" and not g.implicit and g.importance >= 0.8:
            flags.append({"type": "critical_gap", "skill_id": g.skill_id, "assessed": g.mastery,
                          "required": g.required_level,
                          "message": f"{g.name} is central to this goal and currently weak."})
    return flags


def diagnose(state: LearnerState, kn: Knowledge) -> Diagnosis:
    goal = kn.goal(state.profile.goal_id)
    req = kn.expanded_requirements(goal.goal_id)
    gaps: list[SkillGap] = []
    for sid, r in req.items():
        ss = state.skills[sid]
        status = classify(ss, r["required_level"])
        gaps.append(SkillGap(
            skill_id=sid, name=kn.skill_name(sid), mastery=round(ss.p_mastery, 4),
            required_level=r["required_level"], gap=round(max(0.0, r["required_level"] - ss.p_mastery), 4),
            status=status, confidence=ss.confidence, importance=r["importance"],
            implicit=r["implicit"], required_by=sorted(r["required_by"]),
        ))
    gaps.sort(key=lambda g: (g.implicit, -g.importance, g.skill_id))
    ready = readiness(gaps)
    return Diagnosis(
        student_id=state.student_id, goal_id=goal.goal_id, goal_name=goal.name, readiness=ready,
        gaps=gaps,
        demonstrated=[g.skill_id for g in gaps if g.status == "demonstrated"],
        needs_assessment=[g.skill_id for g in gaps if g.status in NEEDS_ASSESSMENT],
        alignment_flags=alignment_flags(state, gaps, ready),
    )
