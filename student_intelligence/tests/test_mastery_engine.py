from __future__ import annotations

import json
import random
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from sie.mastery_engine import irt
from sie.mastery_engine.engine import (Bank, apply, can_start_check, check_next, diagnostic_next, diagnostic_report,
                                       evaluate_check, new_state, practice_next, priors_from_profile, replay, skill_summary)

ROOT = Path(__file__).resolve().parents[2]
GOAL = [{"skill_id": "programming", "name": "Programming", "required_level": 0.75},
        {"skill_id": "probability_statistics", "name": "Probability and statistics", "required_level": 0.7},
        {"skill_id": "data_science_ml", "name": "Data science and ML", "required_level": 0.7},
        {"skill_id": "dsa", "name": "Data structures and algorithms", "required_level": 0.7},
        {"skill_id": "untested_skill", "name": "Untested skill", "required_level": 0.5}]


@pytest.fixture(scope="module")
def bank():
    return Bank.from_files(ROOT / "seed_data/mastery/skills.json", ROOT / "seed_data/mastery/items.json")


def run_diag(bank, oracle, student="s1", session="d1", priors=None):
    events = [{"type": "diagnostic_start", "session_id": session, "at": "2026-12-04T10:00:00Z"}]
    st = replay(student, GOAL, priors or {}, bank, events)
    order = []
    while True:
        nx = diagnostic_next(st, bank)
        if nx["status"] != "question":
            ev = {"type": "diagnostic_end", "reason": nx["stop_reason"]}
            events.append(ev)
            apply(st, bank, ev)
            break
        it = bank.items[nx["item_id"]]
        c, m, conf = oracle(it)
        ev = {"type": "response", "item_id": it["item_id"], "source": "diagnostic", "session_id": session, "correct": c,
              "misconception": m, "confidence": conf, "time_sec": 30, "at": "2026-12-04T10:05:00Z"}
        events.append(ev)
        apply(st, bank, ev)
        order.append(it["item_id"])
    return st, events, order


def wrong_with(item):
    o = next((o for o in item["options"] if not o["correct"]), None)
    if o is None:
        return False, (item.get("misconception_ids") or [None])[0], "sure"
    return False, (None if o["misconception"] == "careless" else o["misconception"]), "sure"


def test_irt_basics():
    assert abs(irt.phi(0) - 0.5) < 1e-7
    assert abs(irt.phi_inv(0.975) - 1.959964) < 1e-5
    assert abs(irt.bar_for(0.5)) < 1e-9 and abs(irt.bar_for(0.7) - 0.5244) < 1e-3
    post = irt.normal_prior(0, 1)
    assert abs(sum(post) - 1) < 1e-12 and abs(irt.mean(post)) < 1e-9
    up = irt.update(post, 1.2, 0.3, 0.25, True, 1.0)
    down = irt.update(post, 1.2, 0.3, 0.25, False, 1.0)
    assert irt.mean(up) > 0 > irt.mean(down)
    assert irt.fisher(0.5, 1.2, 0.3, 0.25) > irt.fisher(-2.5, 1.2, 0.3, 0.25)
    assert irt.fnv1a("abc") == 0x1A47E90B


def test_priors_weak_evidence_only_shift_start():
    pr = priors_from_profile({"self_declared_skills": {"programming": 1.0}}, ["programming"])
    assert 0 < pr["programming"]["mu0"] < 1 and pr["programming"]["sigma0"] < 1
    pr2 = priors_from_profile({"preferences": ["programming"]}, ["programming"])
    assert pr2["programming"]["mu0"] == 0


def test_diagnostic_is_short_and_classifies(bank):
    good = {g["skill_id"]: {"mu0": 0.5, "sigma0": 0.85, "sources": []} for g in GOAL}
    st, _, order = run_diag(bank, lambda it: (True, None, "sure"), priors=good)
    rep = diagnostic_report(st, bank)
    assert rep["status"] == "finished" and len(order) <= 18
    by = {s["skill_id"]: s for s in rep["skills"]}
    assert by["programming"]["state"] in ("above_bar", "uncertain") and by["programming"]["p_above"] > 0.75
    st0, _, _ = run_diag(bank, lambda it: (True, None, "sure"))
    assert all(s["p_above"] > 0.6 for s in diagnostic_report(st0, bank)["skills"] if s["state"] != "not_covered")
    assert by["untested_skill"]["state"] == "not_covered"
    for s in rep["skills"]:
        if s["state"] == "above_bar":
            assert any(r["level"] >= 3 and r["correct"] for r in st["skills"][s["skill_id"]]["responses"])


def test_diagnostic_weak_student_and_inference(bank):
    st, _, order = run_diag(bank, wrong_with)
    rep = diagnostic_report(st, bank)
    states = {s["skill_id"]: s["state"] for s in rep["skills"]}
    assert states["programming"] == "below_bar"
    assert any(v in ("below_bar", "inferred_below") for k, v in states.items() if k in ("data_science_ml", "dsa"))
    assert len(order) < 18


def test_same_log_same_sequence(bank):
    rng_a, rng_b = random.Random(5), random.Random(5)
    _, _, a = run_diag(bank, lambda it: (rng_a.random() < 0.6, None, "unsure"))
    _, _, b = run_diag(bank, lambda it: (rng_b.random() < 0.6, None, "unsure"))
    assert a == b
    _, _, c = run_diag(bank, lambda it: (True, None, "sure"), student="other-student")
    assert c


def test_replay_equals_incremental(bank):
    st, events, _ = run_diag(bank, lambda it: (it["level"] <= 2, None, "unsure"))
    st2 = replay("s1", GOAL, {}, bank, events)
    assert diagnostic_report(st, bank) == diagnostic_report(st2, bank)


def test_misconception_needs_two_picks_or_one_sure(bank):
    st = new_state("s", GOAL, {}, bank)
    it = bank.items["Q_PS_H1"]
    apply(st, bank, {"type": "response", "item_id": it["item_id"], "source": "practice", "correct": False,
                     "misconception": "M-PS-INVERSE", "confidence": "unsure"})
    assert skill_summary(st, bank, "probability_statistics")["misconceptions"] == []
    apply(st, bank, {"type": "response", "item_id": "Q_PS_P3", "source": "practice", "correct": False,
                     "misconception": "M-PS-INVERSE", "confidence": "sure"})
    assert [m["id"] for m in skill_summary(st, bank, "probability_statistics")["misconceptions"]] == ["M-PS-INVERSE"]


def test_practice_repairs_active_misconception_first(bank):
    st = new_state("s", GOAL, {}, bank)
    for _ in range(2):
        apply(st, bank, {"type": "response", "item_id": "Q_PY_D7", "source": "practice", "correct": False,
                         "misconception": "M-PY-ALIAS", "confidence": "sure"})
    nx = practice_next(st, bank, "programming")
    assert nx["mode"] == "repair" and bank.items[nx["item_id"]]["targets_misconception"] == "M-PY-ALIAS"


def test_practice_reaches_ready_and_unlocks_check(bank):
    st = new_state("s", GOAL, {}, bank)
    sid = "probability_statistics"
    assert not can_start_check(st, sid)["ok"]
    for _ in range(40):
        nx = practice_next(st, bank, sid)
        apply(st, bank, {"type": "response", "item_id": nx["item_id"], "source": "practice", "correct": True,
                         "confidence": "sure", "hint": False})
        if can_start_check(st, sid)["ok"]:
            break
    assert can_start_check(st, sid)["ok"]
    assert all(k["p_learned"] >= 0.95 for k in skill_summary(st, bank, sid)["kcs"])


def test_practice_never_repeats_a_just_answered_question(bank):
    from sie.mastery_engine.engine import PRACTICE_COOLDOWN
    for sid in [g["skill_id"] for g in GOAL]:
        pool = bank.pool(sid, "practice")
        if len(pool) < 2:
            continue
        window = min(PRACTICE_COOLDOWN, len(pool) - 1)
        for pattern in ([True], [True, False], [False]):
            st = new_state("s", GOAL, {}, bank)
            history = []
            for n in range(30):
                nx = practice_next(st, bank, sid)
                assert nx["status"] == "question"
                assert nx["item_id"] not in history[-window:], (sid, pattern, history[-window:], nx)
                history.append(nx["item_id"])
                apply(st, bank, {"type": "response", "item_id": nx["item_id"], "source": "practice",
                                 "correct": pattern[n % len(pattern)], "confidence": "sure", "hint": False})


def test_practice_shows_every_question_before_any_repeat(bank):
    for sid in [g["skill_id"] for g in GOAL]:
        pool = bank.pool(sid, "practice")
        if not pool:
            continue
        for pattern in ([True], [False], [True, False, False]):
            st = new_state("s", GOAL, {}, bank)
            got = []
            for n in range(len(pool)):
                nx = practice_next(st, bank, sid)
                assert nx["status"] == "question" and not nx["repeat"]
                got.append(nx["item_id"])
                apply(st, bank, {"type": "response", "item_id": nx["item_id"], "source": "practice",
                                 "correct": pattern[n % len(pattern)], "confidence": "sure", "hint": False,
                                 "misconception": None})
            assert len(set(got)) == len(pool), (sid, got)
            nx = practice_next(st, bank, sid)
            assert nx["repeat"] and nx["seen"] == nx["pool_size"] == len(pool)
            assert "repeat" in nx["why"]


def test_practice_steps_up_after_right_and_down_after_wrong(bank):
    sid = "data_science_ml"
    st = new_state("s", GOAL, {}, bank)
    nx = practice_next(st, bank, sid)
    first = bank.items[nx["item_id"]]["level"]
    apply(st, bank, {"type": "response", "item_id": nx["item_id"], "source": "practice", "correct": True, "hint": False})
    up = practice_next(st, bank, sid)
    assert up["target_level"] == min(5, first + 1)
    assert bank.items[up["item_id"]]["level"] >= first and "harder" in up["why"]
    lv = bank.items[up["item_id"]]["level"]
    apply(st, bank, {"type": "response", "item_id": up["item_id"], "source": "practice", "correct": False, "hint": False})
    down = practice_next(st, bank, sid)
    assert down["target_level"] == max(1, lv - 1)
    assert bank.items[down["item_id"]]["level"] <= lv and "easier" in down["why"]


def test_repair_mode_does_not_repeat_and_explains_the_level(bank):
    sid = "data_science_ml"
    st = new_state("s", GOAL, {}, bank)
    for _ in range(2):
        apply(st, bank, {"type": "response", "item_id": "Q_ML_E1", "source": "practice", "correct": False,
                         "misconception": "M-ML-TASK", "confidence": "sure"})
    shown = []
    for _ in range(len(bank.pool(sid, "practice"))):
        nx = practice_next(st, bank, sid)
        assert nx["item_id"] not in shown
        assert "L" in nx["why"] and ("easier" in nx["why"] or "harder" in nx["why"] or "estimate" in nx["why"])
        shown.append(nx["item_id"])
        apply(st, bank, {"type": "response", "item_id": nx["item_id"], "source": "practice", "correct": True, "hint": False})
    assert bank.items[shown[0]]["targets_misconception"] == "M-ML-TASK"


def _practise_and_check(bank, sid, answer):
    st = new_state("s", GOAL, {}, bank)
    while not can_start_check(st, sid)["ok"]:
        nx = practice_next(st, bank, sid)
        apply(st, bank, {"type": "response", "item_id": nx["item_id"], "source": "practice", "correct": True, "hint": False})
    apply(st, bank, {"type": "check_start", "session_id": "c1", "skill_id": sid})
    used = []
    while True:
        nx = check_next(st, bank)
        if nx["status"] != "question":
            break
        it = bank.items[nx["item_id"]]
        assert it["pool"] == "mastery"
        used.append(it)
        c, m = answer(it)
        apply(st, bank, {"type": "response", "item_id": it["item_id"], "source": "mastery", "session_id": "c1",
                         "correct": c, "misconception": m})
    dec = evaluate_check(st, bank, sid)
    apply(st, bank, {"type": "check_end"})
    return st, dec, used


def test_check_uses_held_out_items_and_certifies(bank):
    st, dec, used = _practise_and_check(bank, "probability_statistics", lambda it: (True, None))
    practice_ids = {r["item_id"] for r in st["skills"]["probability_statistics"]["responses"] if r["source"] == "practice"}
    assert not practice_ids & {i["item_id"] for i in used}
    assert dec["outcome"] == "mastered" and all(c["pass"] for c in dec["conditions"])
    assert dec["evidence"]["practice"] <= 10
    assert skill_summary(st, bank, "probability_statistics")["status"] == "mastered"


def test_check_names_the_failing_condition(bank):
    _, dec, _ = _practise_and_check(bank, "probability_statistics", lambda it: (not it["transfer"], None))
    assert dec["outcome"] in ("almost", "not_yet")
    assert any("transfer" in r for r in dec["reasons"])
    m2 = next(c for c in dec["conditions"] if c["id"] == "M2")
    assert not m2["pass"]


def test_all_wrong_is_not_yet(bank):
    _, dec, _ = _practise_and_check(bank, "data_science_ml", wrong_with_m := (lambda it: wrong_with(it)[:2]))
    assert dec["outcome"] == "not_yet" and dec["p_above"] < 0.5


def test_check_asks_one_written_explanation_and_m4_needs_it(bank):
    sid = "dsa"
    _, dec, used = _practise_and_check(bank, sid, lambda it: (True, None))
    explains = [i for i in used if i["format"] == "short_answer"]
    assert len(explains) == 1 and used.index(explains[0]) == 2
    m4 = next(c for c in dec["conditions"] if c["id"] == "M4")
    assert m4["applicable"] and m4["pass"] and dec["outcome"] == "mastered"


def test_failed_explanation_blocks_mastery_and_round_two_asks_a_fresh_one(bank):
    sid = "programming"
    st, dec, used = _practise_and_check(bank, sid, lambda it: (it["format"] != "short_answer", None))
    m4 = next(c for c in dec["conditions"] if c["id"] == "M4")
    assert m4["applicable"] and not m4["pass"]
    assert dec["outcome"] == "almost" and any("written explanation" in r for r in dec["reasons"])
    first = next(i["item_id"] for i in used if i["format"] == "short_answer")
    ok = can_start_check(st, sid)
    assert ok["ok"] and ok.get("round") == 2
    apply(st, bank, {"type": "check_start", "session_id": "c2", "skill_id": sid, "round": 2})
    asked = []
    while True:
        nx = check_next(st, bank)
        if nx["status"] != "question":
            break
        it = bank.items[nx["item_id"]]
        asked.append(it)
        apply(st, bank, {"type": "response", "item_id": it["item_id"], "source": "mastery", "session_id": "c2",
                         "correct": True, "misconception": None})
    again = [i["item_id"] for i in asked if i["format"] == "short_answer"]
    assert again and first not in again
    assert evaluate_check(st, bank, sid)["outcome"] == "mastered"


def test_typed_answers_have_a_low_guessing_floor(bank):
    c = {i["format"]: i["irt"]["c"] for i in bank.items.values()}
    assert c["mcq"] == 0.25 and c["numeric"] <= 0.02 and c["short_answer"] <= 0.05
    assert all(i["irt"]["c"] < 0.05 for i in bank.items.values() if i["format"] in ("multi_select", "ordering"))


def test_api_routes():
    from sie.api import create_app
    client = TestClient(create_app())
    assert client.get("/mastery/bank/summary").json()["items"] >= 150
    body = {"student_id": "s1", "goal_skills": GOAL, "events": [{"type": "diagnostic_start", "session_id": "d1"}]}
    nx = client.post("/mastery/diagnostic/next", json=body).json()
    assert nx["status"] == "question"
    rep = client.post("/mastery/replay", json=body).json()
    assert rep["diagnostic"]["status"] == "active" and len(rep["skills"]) == len(GOAL)
    ev = client.post("/mastery/check/evaluate", json={**body, "skill_id": "programming"}).json()
    assert ev["outcome"] == "not_yet" and len(ev["conditions"]) == 4
    assert client.post("/mastery/check/evaluate", json={**body, "skill_id": "nope"}).status_code == 422


def test_all_correct_student_gets_above_calls():
    from sie.mastery_engine.simulate import PATH, load_bank
    from sie.mastery_engine.engine import apply, diagnostic_next, diagnostic_report, new_state
    b = load_bank()
    st = new_state("topper", PATH, {}, b)
    apply(st, b, {"type": "diagnostic_start", "session_id": "d1"})
    while (nx := diagnostic_next(st, b))["status"] == "question":
        apply(st, b, {"type": "response", "item_id": nx["item_id"], "source": "diagnostic", "session_id": "d1",
                      "correct": True, "time_sec": 30})
    states = [s["state"] for s in diagnostic_report(st, b)["skills"] if s["items_used"]]
    assert "above_bar" in states and "below_bar" not in states


def test_check_unlocks_when_a_kc_has_no_practice_items():
    from sie.mastery_engine.engine import apply, is_ready, new_state, practice_next
    skills = json.loads((ROOT / "seed_data/mastery/skills.json").read_text(encoding="utf-8"))["skills"]
    items = json.loads((ROOT / "seed_data/mastery/items.json").read_text(encoding="utf-8"))["items"]
    empty = next(k for k in skills if k["skill_id"] == "programming")["kcs"][0]
    b = Bank(skills, [i for i in items if i["pool"] != "practice" or empty["kc_id"] not in i["kc_ids"]])
    st = new_state("s", [{"skill_id": "programming", "required_level": 0.7}], {}, b)
    for _ in range(40):
        if is_ready(st, "programming"):
            break
        nx = practice_next(st, b, "programming")
        apply(st, b, {"type": "response", "item_id": nx["item_id"], "source": "practice", "session_id": "practice", "correct": True})
    assert is_ready(st, "programming")


def _one_answer(bank, correct, time_sec, source="diagnostic", **extra):
    it = next(i for i in bank.items.values() if i["skill_id"] == "probability_statistics" and i["pool"] == "diagnostic")
    st = replay("speed", GOAL, {}, bank, [{"type": "diagnostic_start", "session_id": "d1", "at": "2026-12-04T10:00:00Z"}])
    ev = {"type": "response", "item_id": it["item_id"], "source": source, "session_id": "d1", "correct": correct,
          "misconception": None, "confidence": "sure", "time_sec": time_sec, "at": "2026-12-04T10:05:00Z", **extra}
    apply(st, bank, ev)
    sk = st["skills"]["probability_statistics"]
    return irt.mean(sk["post"]), sk["responses"][-1], it["expected_time_sec"]


def test_speed_counts_a_little_in_tests(bank):
    exp = _one_answer(bank, True, 1)[2]
    normal, rec, _ = _one_answer(bank, True, exp)
    fast, rec_fast, _ = _one_answer(bank, True, exp * 0.4)
    slow, rec_slow, _ = _one_answer(bank, True, exp * 2.5)
    assert rec["speed"] == "normal" and rec_fast["speed"] == "fast" and rec_slow["speed"] == "slow"
    assert slow < normal < fast
    prior = irt.mean(replay("speed", GOAL, {}, bank, [])["skills"]["probability_statistics"]["post"])
    assert fast - normal < normal - prior
    wrong_normal = _one_answer(bank, False, exp)[0]
    wrong_slow = _one_answer(bank, False, exp * 3)[0]
    assert wrong_slow < wrong_normal
    assert _one_answer(bank, False, exp * 0.3)[0] == pytest.approx(wrong_normal)


def test_speed_needs_a_real_attempt_and_a_first_view(bank):
    exp = _one_answer(bank, True, 1)[2]
    normal = _one_answer(bank, True, exp)[0]
    assert _one_answer(bank, True, 2)[1]["speed"] == "normal"
    assert _one_answer(bank, True, exp * 0.4, reopened=True)[1]["speed"] == "normal"
    assert _one_answer(bank, True, exp * 0.4, reopened=True)[0] == pytest.approx(normal)
    assert _one_answer(bank, True, 0)[1]["speed"] is None


def test_scheduled_test_answers_move_the_estimate(bank):
    before = replay("t", GOAL, {}, bank, [])["skills"]["probability_statistics"]
    it = next(i for i in bank.items.values() if i["skill_id"] == "probability_statistics" and i["pool"] == "practice")
    st = replay("t", GOAL, {}, bank, [{"type": "response", "item_id": it["item_id"], "source": "test", "session_id": "st1",
                                       "correct": True, "confidence": "sure", "time_sec": it["expected_time_sec"],
                                       "at": "2026-12-04T10:05:00Z"}])
    sk = st["skills"]["probability_statistics"]
    assert irt.mean(sk["post"]) > irt.mean(before["post"])
    assert st["diagnostic"]["status"] == "none"
    assert sk["kc"] is not None and any(k["n"] == 1 for k in sk["kc"].values())
    assert skill_summary(st, bank, "probability_statistics")["evidence"]["tested"] == 1


def test_practice_never_moves_the_estimate(bank):
    before = replay("t", GOAL, {}, bank, [])["skills"]["probability_statistics"]
    it = next(i for i in bank.items.values() if i["skill_id"] == "probability_statistics" and i["pool"] == "practice")
    st = replay("t", GOAL, {}, bank, [{"type": "response", "item_id": it["item_id"], "source": "practice",
                                       "correct": True, "confidence": "sure", "at": "2026-12-04T10:05:00Z"}])
    assert st["skills"]["probability_statistics"]["post"] == before["post"]
