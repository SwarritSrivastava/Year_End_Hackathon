from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from sie import bkt
from sie.diagnosis import classify
from sie.engine import NotFound, StudentIntelligenceEngine
from sie.evidence import initial_skill_states
from sie.knowledge import Knowledge, KnowledgeError
from sie.schemas import (Action, ActivityEvent, BKTParams, Constraints, DiagnosticScore,
                         KnowledgeBase, StudentProfile)
from tests.simulated_students import SimulatedLearner, evaluate_bkt, generate_profiles, make_events, run_journey
from sie.store import JSONFileStore

ROOT = Path(__file__).resolve().parent.parent
KB_PATH = ROOT / "tests" / "fixtures" / "sample_knowledge.json"
T0 = datetime(2026, 8, 1, tzinfo=timezone.utc)


@pytest.fixture
def kn():
    return Knowledge.from_file(KB_PATH)


@pytest.fixture
def eng(kn):
    return StudentIntelligenceEngine(kn)


def profile(**kw) -> StudentProfile:
    base = dict(student_id="S1", goal_id="software_engineer",
                diagnostic_scores=[DiagnosticScore(skill_id="SK_PROG_FUND", score=0.8, n_items=10),
                                   DiagnosticScore(skill_id="SK_DISCRETE_MATH", score=0.75, n_items=10),
                                   DiagnosticScore(skill_id="SK_DSA", score=0.3, n_items=10)],
                constraints=Constraints(hours_per_week=8))
    base.update(kw)
    return StudentProfile(**base)


def test_bkt_correct_raises_wrong_lowers():
    p = BKTParams()
    post_c, _ = bkt.update(0.4, True, p)
    post_w, _ = bkt.update(0.4, False, p)
    assert post_c > 0.4 > post_w


def test_bkt_matches_hand_calculation():
    p = BKTParams(p_init=0.3, p_learn=0.1, p_guess=0.2, p_slip=0.1)
    post, nxt = bkt.update(0.3, True, p)
    exp_post = 0.3 * 0.9 / (0.3 * 0.9 + 0.7 * 0.2)
    assert post == pytest.approx(exp_post, abs=1e-6)
    assert nxt == pytest.approx(exp_post + (1 - exp_post) * 0.1, abs=1e-6)


def test_bkt_sequence_from_spec_updates_every_step():
    tr = bkt.trace([True, False, True, True, False], BKTParams())
    assert len(tr) == 5
    assert tr[0] > tr[1] < tr[2] < tr[3] > tr[4]


def test_hard_correct_is_stronger_evidence_than_easy_correct():
    p = BKTParams()
    easy, _ = bkt.update(0.3, True, p, "easy")
    hard, _ = bkt.update(0.3, True, p, "hard")
    assert hard > easy


def test_fit_recovers_parameters():
    ev = evaluate_bkt(n_train=300, n_test=150, n_items=15, seed=3)
    f, t = ev["fitted_params"], ev["true_params"]
    assert abs(f["p_learn"] - t["p_learn"]) < 0.08
    assert abs(f["p_guess"] - t["p_guess"]) < 0.08
    assert abs(f["p_slip"] - t["p_slip"]) < 0.08
    assert ev["next_answer_auc"]["bkt"] > ev["next_answer_auc"]["running_accuracy_baseline"]


def test_invert_score_monotone():
    p = BKTParams()
    vals = [bkt.invert_score(s, p, 10) for s in (0.1, 0.4, 0.7, 0.95)]
    assert vals == sorted(vals)


def test_a_claim_is_weaker_than_a_test(kn):
    st = initial_skill_states(profile(self_declared_skills={"SK_OOP": 1.0}), kn)
    assert classify(st["SK_OOP"], 0.5) == "claimed_unverified"
    assert st["SK_OOP"].p_mastery < 0.45
    assert st["SK_PROG_FUND"].confidence > st["SK_OOP"].confidence


def test_cycle_detection(kn):
    raw = json.loads(KB_PATH.read_text())
    for s in raw["skills"]:
        if s["skill_id"] == "SK_PROG_FUND":
            s["prerequisites"] = ["SK_DSA"]
    with pytest.raises(KnowledgeError, match="cycle"):
        Knowledge(KnowledgeBase.model_validate(raw))


def test_implicit_prerequisites_added(kn):
    req = kn.expanded_requirements("software_engineer")
    assert req["SK_DISCRETE_MATH"]["implicit"] is True
    assert "SK_DSA" in req["SK_DISCRETE_MATH"]["required_by"]
    assert req["SK_DSA"]["implicit"] is False


def test_onboarding_flags_claim_vs_evidence(eng):
    eng.upsert_profile(profile(self_declared_skills={"SK_DSA": 0.9}))
    d = eng.diagnosis("S1")
    assert any(f["type"] == "claim_vs_evidence" and f["skill_id"] == "SK_DSA" for f in d.alignment_flags)
    assert "SK_OOP" in d.needs_assessment


def test_weak_prerequisite_triggers_prerequisite_revision(eng):
    eng.upsert_profile(profile(diagnostic_scores=[
        DiagnosticScore(skill_id="SK_PROG_FUND", score=0.8, n_items=10),
        DiagnosticScore(skill_id="SK_DISCRETE_MATH", score=0.3, n_items=10),
        DiagnosticScore(skill_id="SK_DSA", score=0.2, n_items=10)]))
    d = [x for x in eng.decisions("S1") if x.skill_id == "SK_DSA"][0]
    assert d.action == Action.PREREQUISITE_REVISION
    assert d.target_skill_id == "SK_DISCRETE_MATH"


def test_repeated_misconception_triggers_revision(eng):
    eng.upsert_profile(profile())
    res = [(False, "off_by_one"), (True, None), (False, "off_by_one"), (True, None)]
    eng.record_assessments(make_events("S1", "SK_DSA", res, T0, "q"))
    d = [x for x in eng.decisions("S1") if x.skill_id == "SK_DSA"][0]
    assert d.action == Action.REVISION
    assert "repeated_misconception" in d.reason_codes


def test_strong_results_reach_progress_and_skip_content(eng):
    eng.upsert_profile(profile())
    eng.record_assessments(make_events("S1", "SK_DSA", [(True, None)] * 8, T0, "q"))
    d = [x for x in eng.decisions("S1") if x.skill_id == "SK_DSA"][0]
    assert d.action == Action.PROGRESS
    assert "SK_DSA" in eng.diagnosis("S1").demonstrated


def test_strong_vs_weak_quiz_give_different_plans(kn):
    out = {}
    for name, res in {"strong": [(True, None)] * 6, "weak": [(False, None)] * 6}.items():
        e = StudentIntelligenceEngine(kn)
        e.upsert_profile(profile())
        e.record_assessments(make_events("S1", "SK_DSA", res, T0, name))
        out[name] = [x for x in e.decisions("S1") if x.skill_id == "SK_DSA"][0].action
    assert out["strong"] != out["weak"]


def test_module_completion_is_not_mastery(eng):
    eng.upsert_profile(profile())
    before = eng.get_state("S1").skills["SK_DSA"].p_mastery
    eng.record_activity(ActivityEvent(student_id="S1", activity_type="module_completed", skill_ids=["SK_DSA"],
                                      timestamp=T0))
    st = eng.get_state("S1")
    assert st.skills["SK_DSA"].p_mastery == before
    d = [x for x in eng.decisions("S1") if x.skill_id == "SK_DSA"][0]
    assert d.action in (Action.REASSESS, Action.PREREQUISITE_REVISION)


def test_stuck_learner_gets_alternate_resource(eng):
    eng.upsert_profile(profile())
    res = [(True, None), (False, None), (False, None), (True, None)] * 3
    eng.record_assessments(make_events("S1", "SK_DSA", res, T0, "q"))
    d = [x for x in eng.decisions("S1") if x.skill_id == "SK_DSA"][0]
    assert d.action == Action.ALTERNATE_RESOURCE and d.change_resource


def test_reattempts_do_not_count_as_bkt_evidence(eng):
    eng.upsert_profile(profile())
    evs = make_events("S1", "SK_DSA", [(True, None)] * 3, T0, "q")
    for e in evs:
        e.attempt_number = 2
    eng.record_assessments(evs)
    ss = eng.get_state("S1").skills["SK_DSA"]
    assert ss.n_obs == 0 and ss.total_attempts == 3


def test_idempotent_events(eng):
    eng.upsert_profile(profile())
    evs = make_events("S1", "SK_DSA", [(True, None)] * 3, T0, "q")
    eng.record_assessments(evs)
    p1 = eng.get_state("S1").skills["SK_DSA"].p_mastery
    r = eng.record_assessments(evs)
    assert r["duplicates_ignored"] == 3
    assert eng.get_state("S1").skills["SK_DSA"].p_mastery == p1


def test_incremental_equals_full_rebuild_and_out_of_order(kn):
    res = [(True, None), (False, "x"), (True, None), (True, None), (False, None)]
    a = StudentIntelligenceEngine(kn); a.upsert_profile(profile())
    a.record_assessments(make_events("S1", "SK_DSA", res, T0, "q"))
    b = StudentIntelligenceEngine(kn); b.upsert_profile(profile())
    evs = make_events("S1", "SK_DSA", res, T0, "q")
    b.record_assessments(evs[3:])
    out = b.record_assessments(evs[:3])
    assert out["rebuilt"] is True
    assert a.get_state("S1").skills["SK_DSA"].p_mastery == pytest.approx(b.get_state("S1").skills["SK_DSA"].p_mastery)


def test_profile_edit_triggers_reprocessing(eng):
    eng.upsert_profile(profile())
    before = eng.get_state("S1").skills["SK_DBMS"].p_mastery
    eng.upsert_profile(profile(diagnostic_scores=profile().diagnostic_scores +
                               [DiagnosticScore(skill_id="SK_DBMS", score=0.9, n_items=10)]))
    assert eng.get_state("S1").skills["SK_DBMS"].p_mastery > before


def test_goal_change_preserves_and_transfers(eng):
    eng.upsert_profile(profile())
    eng.record_assessments(make_events("S1", "SK_DBMS", [(True, None)] * 6, T0, "db"))
    dsa_before = eng.get_state("S1").skills["SK_DSA"].p_mastery
    out = eng.change_goal("S1", "data_scientist", "changed mind")
    gc = out["goal_change"]
    st = eng.get_state("S1")
    assert "SK_PROG_FUND" in gc["preserved_evidence"]
    assert any(t["to_skill"] == "SK_SQL" for t in gc["transferred"])
    assert st.skills["SK_SQL"].transferred_from == "SK_DBMS"
    assert st.skills["SK_DSA"].p_mastery == dsa_before
    assert [g.to_goal for g in st.goal_history] == ["software_engineer", "data_scientist"]
    sql = [x for x in eng.decisions("S1") if x.skill_id == "SK_SQL"][0]
    assert sql.action == Action.ASSESS


def test_claims_are_never_transferred(eng):
    eng.upsert_profile(profile(self_declared_skills={"SK_DBMS": 1.0}))
    out = eng.change_goal("S1", "data_scientist")
    assert not any(t["to_skill"] == "SK_SQL" for t in out["goal_change"]["transferred"])


def test_unknown_student_raises(eng):
    with pytest.raises(NotFound):
        eng.diagnosis("nobody")


def test_json_store_roundtrip(kn, tmp_path):
    e = StudentIntelligenceEngine(kn, JSONFileStore(tmp_path))
    e.upsert_profile(profile())
    e.record_assessments(make_events("S1", "SK_DSA", [(True, None)] * 3, T0, "q"))
    e2 = StudentIntelligenceEngine(kn, JSONFileStore(tmp_path))
    assert e2.get_state("S1").skills["SK_DSA"].n_obs == 3


def test_kb_reload_reprocesses(eng, kn):
    eng.upsert_profile(profile())
    raw = json.loads(KB_PATH.read_text())
    raw["version"] = "sample-0.2"
    for g in raw["goals"]:
        if g["goal_id"] == "software_engineer":
            g["requirements"] = [r for r in g["requirements"] if r["skill_id"] != "SK_NETWORKS"]
    n = eng.reload_knowledge(Knowledge(KnowledgeBase.model_validate(raw)))
    assert n == 1
    assert all(g.skill_id != "SK_NETWORKS" for g in eng.diagnosis("S1").gaps)


def test_all_generated_profiles_run(kn):
    e = StudentIntelligenceEngine(kn)
    profs = generate_profiles(80, seed=1)
    for item in profs:
        p = StudentProfile.model_validate(item["profile"])
        e.upsert_profile(p)
        d = e.diagnosis(p.student_id)
        assert 0 <= d.readiness <= 1
        for x in e.decisions(p.student_id):
            assert x.action.value == "progress" or x.skill_id not in d.demonstrated


def test_simulated_journey_improves_readiness(kn):
    e = StudentIntelligenceEngine(kn)
    e.upsert_profile(profile())
    start = e.diagnosis("S1").readiness
    learner = SimulatedLearner({"SK_PROG_FUND": 0.8, "SK_DISCRETE_MATH": 0.7, "SK_DSA": 0.3, "SK_DBMS": 0.1,
                                "SK_OOP": 0.4, "SK_OS": 0.2, "SK_NETWORKS": 0.3}, seed=5)
    log = run_journey(e, "S1", learner, rounds=12)
    assert e.diagnosis("S1").readiness > start
    assert len(log) > 0


def test_deterministic_rerun(kn):
    def run():
        e = StudentIntelligenceEngine(kn)
        e.upsert_profile(profile())
        e.record_assessments(make_events("S1", "SK_DSA", [(True, None), (False, "x")] * 3, T0, "q"))
        return [(d.skill_id, d.action, d.priority) for d in e.decisions("S1")]
    assert run() == run()


def test_mastery_weighs_all_answers_not_the_last_two():
    from datetime import datetime
    from sie.mastery import apply_assessment
    from sie.schemas import AssessmentEvent, BKTParams, SkillState

    def run(seq, p0=0.25):
        ss = SkillState(skill_id="x", p_mastery=p0)
        for i, c in enumerate(seq):
            apply_assessment(ss, AssessmentEvent(event_id=str(i), student_id="s", question_id=f"q{i}", skill_id="x",
                                                 correct=bool(c), timestamp=datetime(2027, 1, 1, 0, i)), BKTParams())
        return ss.p_mastery

    assert run([0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 1]) < 0.5
    assert run([1] * 12) > 0.95
    assert run([0] * 6 + [1] * 6) > 0.6


def test_overclaim_on_tested_skills_discounts_untested_claims():
    from sie.mastery import calibrate_claims
    from sie.schemas import BKTParams, EvidenceRecord, SkillState

    def st(claim, n_obs=0, w_correct=0.0, w_total=0.0):
        recs = [EvidenceRecord(source="default_prior", value=0.2, weight=0.1, detail=""),
                EvidenceRecord(source="self_declared", value=0.45, weight=0.15, detail="")]
        return SkillState(skill_id="x", p_mastery=0.33, claimed_level=claim, n_obs=n_obs, w_correct=w_correct,
                          w_total=w_total, prior_evidence=recs)

    skills = {"tested": st(0.9, n_obs=4, w_correct=0.6, w_total=4.5), "untested": st(0.9)}
    assert calibrate_claims(skills, lambda _: BKTParams()) == ["untested"]
    assert skills["untested"].p_mastery == 0.2 and skills["untested"].claim_discounted
    honest = {"tested": st(0.3, n_obs=4, w_correct=1.5, w_total=4.5), "untested": st(0.9)}
    calibrate_claims(honest, lambda _: BKTParams())
    assert not honest["untested"].claim_discounted and honest["untested"].p_mastery == 0.35


def test_retired_items_are_not_served_again():
    from sie.mastery_engine.simulate import PATH, load_bank
    from sie.mastery_engine.engine import apply, diagnostic_next, new_state
    b = load_bank()
    st = new_state("s", PATH, {}, b)
    apply(st, b, {"type": "diagnostic_start", "session_id": "d1"})
    first = diagnostic_next(st, b)["item_id"]
    st2 = new_state("s", PATH, {}, b)
    apply(st2, b, {"type": "retire_items", "item_ids": [first]})
    apply(st2, b, {"type": "diagnostic_start", "session_id": "d1"})
    assert diagnostic_next(st2, b)["item_id"] != first
