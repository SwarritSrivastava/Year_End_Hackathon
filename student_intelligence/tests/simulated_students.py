from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

import numpy as np

from sie import bkt
from sie.schemas import (AssessmentEvent, BKTParams, Constraints, DiagnosticScore, StudentProfile)


def generate_sequences(params: BKTParams, n_students: int, n_items: int, seed: int = 0):
    rng = np.random.default_rng(seed)
    seqs, final = [], []
    for _ in range(n_students):
        known = rng.random() < params.p_init
        seq = []
        for _ in range(n_items):
            p_c = (1 - params.p_slip) if known else params.p_guess
            seq.append(int(rng.random() < p_c))
            if not known and rng.random() < params.p_learn:
                known = True
        seqs.append(seq)
        final.append(int(known))
    return seqs, final


def _auc(y, p) -> float:
    try:
        from sklearn.metrics import roc_auc_score
        return float(roc_auc_score(y, p))
    except Exception:
        y, p = np.asarray(y), np.asarray(p)
        pos, neg = p[y == 1], p[y == 0]
        if len(pos) == 0 or len(neg) == 0:
            return float("nan")
        return float(((pos[:, None] > neg[None, :]).mean() + 0.5 * (pos[:, None] == neg[None, :]).mean()))


def evaluate_bkt(true: BKTParams | None = None, n_train: int = 300, n_test: int = 200, n_items: int = 15,
                 seed: int = 7) -> dict:
    true = true or BKTParams(p_init=0.25, p_learn=0.15, p_guess=0.2, p_slip=0.1)
    train, _ = generate_sequences(true, n_train, n_items, seed)
    test, test_final = generate_sequences(true, n_test, n_items, seed + 1)
    fitted, ll = bkt.fit(train)

    p_bkt, y = bkt.predictions(test, fitted)
    p_base = []
    for seq in test:
        c = n = 0
        for obs in seq:
            p_base.append((c + 0.5) / (n + 1))
            c += obs
            n += 1
    final_est = [bkt.trace(seq, fitted)[-1] for seq in test]
    pct_est = [sum(seq) / len(seq) for seq in test]
    acc_bkt = float(np.mean([(e >= 0.5) == bool(t) for e, t in zip(final_est, test_final)]))
    acc_pct = float(np.mean([(e >= 0.7) == bool(t) for e, t in zip(pct_est, test_final)]))
    rmse = lambda p: float(np.sqrt(np.mean((np.asarray(p) - np.asarray(y)) ** 2)))
    return {
        "true_params": true.model_dump(), "fitted_params": {k: round(v, 3) for k, v in fitted.model_dump().items()},
        "train_log_likelihood": round(ll, 2),
        "next_answer_auc": {"bkt": round(_auc(y, p_bkt), 4), "running_accuracy_baseline": round(_auc(y, p_base), 4)},
        "next_answer_rmse": {"bkt": round(rmse(p_bkt), 4), "running_accuracy_baseline": round(rmse(p_base), 4)},
        "final_mastery_classification_accuracy": {"bkt_p>=0.5": round(acc_bkt, 4), "quiz_percent>=70%": round(acc_pct, 4)},
        "n_train_students": n_train, "n_test_students": n_test, "items_per_student": n_items,
    }


GOALS = ["software_engineer", "data_scientist"]
PREFS = [["short videos", "hands-on coding problems"], ["reading", "worked examples"], ["projects"],
         ["lecture notes"], ["practice tests", "flashcards"]]
DIAG_SKILLS = {
    "software_engineer": ["SK_PROG_FUND", "SK_DISCRETE_MATH", "SK_DSA", "SK_DBMS"],
    "data_scientist": ["SK_PYTHON", "SK_PROBABILITY", "SK_STATISTICS", "SK_LINEAR_ALGEBRA", "SK_SQL"],
}


def generate_profiles(n: int = 60, seed: int = 42) -> list[dict]:
    rng = random.Random(seed)
    out = []
    for i in range(n):
        goal = GOALS[i % len(GOALS)]
        scenario = "typical"
        diag = [DiagnosticScore(skill_id=s, score=round(rng.uniform(0.05, 0.95), 2), n_items=rng.choice([6, 8, 10]))
                for s in rng.sample(DIAG_SKILLS[goal], k=rng.randint(1, len(DIAG_SKILLS[goal])))]
        claims = {}
        k = i % 4
        if k == 1:
            scenario = "claim_conflicts_with_evidence"
            weak = diag[0].skill_id
            diag[0] = DiagnosticScore(skill_id=weak, score=0.2, n_items=10)
            claims[weak] = 0.85
        elif k == 2:
            scenario = "no_diagnostic_yet"
            diag = []
            claims = {DIAG_SKILLS[goal][0]: 0.6}
        elif k == 3:
            scenario = "will_change_goal"
        profile = StudentProfile(
            student_id=f"SIM{i + 1:03d}", goal_id=goal, self_declared_skills=claims, diagnostic_scores=diag,
            constraints=Constraints(hours_per_week=rng.choice([4, 6, 8, 10, 12, 15])), preferences=rng.choice(PREFS),
        )
        out.append({"scenario": scenario, "profile": profile.model_dump(mode="json")})
    return out


class SimulatedLearner:
    def __init__(self, abilities: dict[str, float], learn_rate: float = 0.08, seed: int = 0,
                 misconceptions: dict[str, str] | None = None):
        self.ab = dict(abilities)
        self.lr = learn_rate
        self.rng = random.Random(seed)
        self.misc = misconceptions or {}

    def answer(self, skill: str, difficulty: str = "medium") -> tuple[bool, str | None]:
        a = self.ab.get(skill, 0.1)
        adj = {"easy": 0.15, "medium": 0.0, "hard": -0.15}[difficulty]
        p = min(0.97, max(0.03, 0.15 + 0.8 * a + adj))
        ok = self.rng.random() < p
        self.ab[skill] = min(1.0, a + self.lr * (1 - a))
        tag = None if ok else self.misc.get(skill)
        return ok, tag

    def study(self, skill: str, amount: float = 0.1):
        a = self.ab.get(skill, 0.1)
        self.ab[skill] = min(1.0, a + amount * (1 - a))


def make_events(student_id: str, skill_id: str, results: list[tuple[bool, str | None]], start: datetime,
                prefix: str, difficulty: str = "medium", source: str = "quiz") -> list[AssessmentEvent]:
    return [AssessmentEvent(event_id=f"{prefix}-{i}", student_id=student_id, question_id=f"{prefix}-Q{i}",
                            skill_id=skill_id, correct=ok, misconception_tag=tag, difficulty=difficulty, source=source,
                            time_spent_sec=60, expected_time_sec=60, timestamp=start + timedelta(minutes=i))
            for i, (ok, tag) in enumerate(results)]


def run_journey(engine, student_id: str, learner: SimulatedLearner, rounds: int = 8, items_per_round: int = 5,
                start: datetime | None = None) -> list[dict]:
    t = start or datetime(2026, 8, 1, tzinfo=timezone.utc)
    log = []
    for r in range(rounds):
        decs = [d for d in engine.decisions(student_id) if d.action.value != "progress"]
        if not decs:
            log.append({"round": r + 1, "action": "goal_ready"})
            break
        d = decs[0]
        target = d.target_skill_id
        if d.action.value in ("foundation", "revision", "prerequisite_revision", "practice", "alternate_resource"):
            learner.study(target, 0.15 if d.action.value != "alternate_resource" else 0.25)
        res = [learner.answer(target) for _ in range(items_per_round)]
        out = engine.record_assessments(make_events(student_id, target, res, t, f"{student_id}-R{r}"))
        t += timedelta(days=3)
        log.append({"round": r + 1, "action": d.action.value, "skill": target, "correct": sum(o for o, _ in res),
                    "of": items_per_round, "mastery_after": engine.get_state(student_id).skills[target].p_mastery,
                    "readiness": out["readiness"], "plan_version": out["plan_version"]})
    return log
