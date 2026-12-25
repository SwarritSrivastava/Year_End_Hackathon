from __future__ import annotations

from .bkt import invert_score, predict_correct, update
from .evidence import compute_confidence
from .schemas import AssessmentEvent, BKTParams, SkillState

RECENT_WINDOW = 10
TRACE_WINDOW = 30
FAST_RATIO = 0.3
SLOW_RATIO = 2.0
EVIDENCE_DECAY = 0.9
PRIOR_PSEUDO = 2.0
CAP_MARGIN = 0.15
SPEED_FAST = 0.5
SPEED_MIN_SEC = 5.0
SPEED_NUDGE = 0.04


def evidence_level(ss: SkillState, params: BKTParams) -> float:
    acc = ss.w_correct / ss.w_total if ss.w_total > 0 else predict_correct(ss.p_mastery, params)
    return invert_score(acc, params, n_items=max(1, round(ss.w_total)))


def speed_label(ev: AssessmentEvent) -> str | None:
    src = getattr(ev.source, "value", ev.source)
    if src == "exercise" or ev.time_spent_sec is None or not ev.expected_time_sec or ev.time_spent_sec <= 0:
        return None
    r = ev.time_spent_sec / ev.expected_time_sec
    if r >= SLOW_RATIO:
        return "slow"
    if r <= SPEED_FAST and ev.time_spent_sec >= SPEED_MIN_SEC:
        return "fast"
    return "normal"


def apply_assessment(ss: SkillState, ev: AssessmentEvent, params: BKTParams) -> dict:
    before = ss.p_mastery
    ss.total_attempts += 1
    info = {"skill_id": ss.skill_id, "question_id": ev.question_id, "correct": ev.correct,
            "attempt": ev.attempt_number, "before": round(before, 4)}

    if ev.attempt_number == 1:
        if ss.w_total == 0:
            ss.w_total = PRIOR_PSEUDO
            ss.w_correct = PRIOR_PSEUDO * predict_correct(ss.p_mastery, params)
        post, nxt = update(ss.p_mastery, ev.correct, params, ev.difficulty, ev.source)
        speed = speed_label(ev)
        if speed == "fast" and ev.correct:
            nxt += SPEED_NUDGE * (1 - nxt)
        elif speed == "slow":
            nxt -= SPEED_NUDGE * nxt * (1.0 if ev.correct else 0.5)
        if speed:
            info["speed"] = speed
        ss.w_total = ss.w_total * EVIDENCE_DECAY + 1.0
        ss.w_correct = ss.w_correct * EVIDENCE_DECAY + (1.0 if ev.correct else 0.0)
        cap = evidence_level(ss, params) + CAP_MARGIN
        if nxt > cap:
            info["capped_from"] = round(nxt, 4)
            nxt = cap
        ss.p_mastery = round(nxt, 4)
        ss.n_obs += 1
        ss.n_correct += int(ev.correct)
        ss.recent = (ss.recent + [ev.correct])[-RECENT_WINDOW:]
        ss.mastery_trace = (ss.mastery_trace + [ss.p_mastery])[-TRACE_WINDOW:]
        info["posterior"] = round(post, 4)
        info["used_for_bkt"] = True
    else:
        info["used_for_bkt"] = False

    if not ev.correct and ev.misconception_tag:
        tag = ev.misconception_tag
        ss.misconceptions[tag] = ss.misconceptions.get(tag, 0) + 1
        ss.recent_misconceptions = (ss.recent_misconceptions + [tag])[-RECENT_WINDOW:]

    if ev.time_spent_sec is not None and ev.expected_time_sec:
        ratio = ev.time_spent_sec / ev.expected_time_sec
        if ratio < FAST_RATIO and not ev.correct:
            ss.fast_wrong += 1
            info["flag"] = "fast_wrong"
        elif ratio > SLOW_RATIO and ev.correct:
            ss.slow_correct += 1
            info["flag"] = "slow_correct"

    if ss.transferred_from and ss.n_obs >= 3:
        ss.transferred_from = None
    ss.last_assessed_at = ev.timestamp
    ss.confidence = compute_confidence(ss)
    info["after"] = ss.p_mastery
    return info


OVERCLAIM_GAP = 0.25
OVERCLAIM_MIN_OBS = 2


def calibrate_claims(skills: dict[str, SkillState], params_for) -> list[str]:
    gaps = [ss.claimed_level - evidence_level(ss, params_for(sid)) for sid, ss in skills.items()
            if ss.claimed_level is not None and ss.n_obs >= OVERCLAIM_MIN_OBS]
    over = bool(gaps) and sum(gaps) / len(gaps) >= OVERCLAIM_GAP
    changed = []
    for sid, ss in skills.items():
        if ss.n_obs > 0 or ss.transferred_from or ss.claimed_level is None:
            continue
        keep = [r for r in ss.prior_evidence if not (over and r.source == "self_declared")]
        den = sum(r.weight for r in keep)
        if not den:
            continue
        p = round(sum(r.value * r.weight for r in keep) / den, 4)
        if p != ss.p_mastery or ss.claim_discounted != over:
            ss.p_mastery, ss.claim_discounted = p, over
            changed.append(sid)
    return changed
