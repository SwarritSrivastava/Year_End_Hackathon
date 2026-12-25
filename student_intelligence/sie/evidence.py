from __future__ import annotations

import math

from .bkt import invert_score
from .knowledge import Knowledge
from .schemas import EvidenceRecord, SkillState, StudentProfile, TransferRecord

WEIGHTS = {
    "diagnostic_aggregate": 1.0,
    "self_declared": 0.15,
    "default_prior": 0.10,
}
SELF_DECLARED_CAP = 0.45

def compute_confidence(ss: SkillState) -> float:
    eff = ss.n_obs + ss.diagnostic_items
    for ev in ss.prior_evidence:
        eff += {"self_declared": 0.3, "transferred": 1.0}.get(ev.source, 0.0)
    return round(1 - math.exp(-eff / 6.0), 4)


def initial_skill_states(profile: StudentProfile, kn: Knowledge,
                         transfers: list[TransferRecord] | None = None) -> dict[str, SkillState]:
    est: dict[str, list[EvidenceRecord]] = {sid: [] for sid in kn.skills}

    for d in profile.diagnostic_scores:
        if d.skill_id in est:
            p = invert_score(d.score, kn.bkt_params(d.skill_id), d.n_items)
            w = WEIGHTS["diagnostic_aggregate"] * min(1.0, 0.4 + d.n_items / 15)
            est[d.skill_id].append(EvidenceRecord(source="diagnostic_aggregate", value=p, weight=w,
                                                  detail=f"score {d.score:.0%} on {d.n_items} items"))

    for sid, claim in profile.self_declared_skills.items():
        if sid in est:
            est[sid].append(EvidenceRecord(source="self_declared", value=round(min(SELF_DECLARED_CAP, 0.1 + 0.4 * claim), 4),
                                           weight=WEIGHTS["self_declared"], detail=f"claims {claim:.0%}"))

    tmap = {t.to_skill: t for t in (transfers or [])}
    states: dict[str, SkillState] = {}
    for sid in kn.skills:
        params = kn.bkt_params(sid)
        records = [EvidenceRecord(source="default_prior", value=params.p_init, weight=WEIGHTS["default_prior"],
                                  detail="knowledge-base default")] + est[sid]
        num = sum(r.value * r.weight for r in records)
        den = sum(r.weight for r in records)
        p = num / den
        diag_items = sum(d.n_items for d in profile.diagnostic_scores if d.skill_id == sid)
        ds = [d for d in profile.diagnostic_scores if d.skill_id == sid]
        diag_acc = (sum(d.score * d.n_items for d in ds) / diag_items) if diag_items else None
        ss = SkillState(skill_id=sid, p_mastery=round(p, 4), diagnostic_items=diag_items,
                        diagnostic_accuracy=diag_acc, prior_evidence=records)
        ss.claimed_level = profile.self_declared_skills.get(sid)

        t = tmap.get(sid)
        if t is not None and diag_items == 0 and t.value > ss.p_mastery:
            ss.p_mastery = round(t.value, 4)
            ss.transferred_from = t.from_skill
            ss.prior_evidence.append(EvidenceRecord(source="transferred", value=t.value, weight=t.transfer,
                                                    detail=f"from {t.from_skill} x{t.transfer}"))
        ss.mastery_trace = [ss.p_mastery]
        ss.confidence = compute_confidence(ss)
        states[sid] = ss
    return states
