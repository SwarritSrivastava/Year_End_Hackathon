from __future__ import annotations

import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "student_intelligence"))
from sie.mastery_engine.engine import (Bank, apply, can_start_check, check_next, diagnostic_next, diagnostic_report,
                                       evaluate_check, new_state, practice_next, skill_summary)

GOAL = [{"skill_id": "programming", "name": "Programming", "required_level": 0.75},
        {"skill_id": "probability_statistics", "name": "Probability and statistics", "required_level": 0.7},
        {"skill_id": "data_science_ml", "name": "Data science and machine learning", "required_level": 0.7},
        {"skill_id": "dsa", "name": "Data structures and algorithms", "required_level": 0.7},
        {"skill_id": "untested_skill", "name": "Untested skill", "required_level": 0.5}]


def scenario(bank, name, p_right, seed, priors):
    rng = random.Random(seed)
    st = new_state(name, GOAL, priors, bank)
    events, steps = [], []

    def push(ev):
        events.append(ev)
        apply(st, bank, ev)

    def answer(it, src, sess, i):
        ok = rng.random() < p_right
        mis = None
        if not ok:
            wrong = [o["misconception"] for o in it["options"] if not o["correct"]] or [None] + it.get("misconception_ids", [])
            o = rng.choice(wrong)
            mis = None if o == "careless" else o
        conf = rng.choice(["sure", "unsure", "guess"])
        return {"type": "response", "item_id": it["item_id"], "source": src, "session_id": sess, "correct": ok,
                "misconception": mis, "confidence": conf, "hint": src == "practice" and rng.random() < 0.2,
                "time_sec": (12, 30, 50, 140, 200)[i % 5] + i % 7, "at": f"2026-12-0{4 + (i // 40)}T10:{i % 60:02d}:00Z"}

    push({"type": "diagnostic_start", "session_id": "d1", "at": "2026-12-04T10:00:00Z"})
    i = 0
    while True:
        nx = diagnostic_next(st, bank)
        steps.append({"after": len(events), "kind": "diagnostic", "next": nx.get("item_id") or nx.get("stop_reason")})
        if nx["status"] != "question":
            push({"type": "diagnostic_end", "reason": nx["stop_reason"]})
            break
        push(answer(bank.items[nx["item_id"]], "diagnostic", "d1", i))
        i += 1
    sid = "probability_statistics"
    for _ in range(25):
        nx = practice_next(st, bank, sid)
        steps.append({"after": len(events), "kind": "practice", "next": nx.get("item_id")})
        push(answer(bank.items[nx["item_id"]], "practice", "p1", i))
        i += 1
    steps.append({"after": len(events), "kind": "can_start", "next": can_start_check(st, sid)["ok"]})
    push({"type": "check_start", "session_id": "c1", "skill_id": sid, "round": 1})
    while True:
        nx = check_next(st, bank)
        steps.append({"after": len(events), "kind": "check", "next": nx.get("item_id") or nx.get("stop_reason")})
        if nx["status"] != "question":
            break
        push(answer(bank.items[nx["item_id"]], "mastery", "c1", i))
        i += 1
    dec = evaluate_check(st, bank, sid)
    push({"type": "check_end"})
    rep = diagnostic_report(st, bank)
    return {"name": name, "priors": priors, "goal": GOAL, "events": events, "steps": steps,
            "expect": {"decision": {k: dec[k] for k in ("outcome", "p_above", "theta", "se", "evidence")},
                       "conditions": [c["pass"] for c in dec["conditions"]],
                       "skills": [{k: s[k] for k in ("skill_id", "theta", "se", "p_above", "mastery", "status", "state")}
                                  | {"kcs": [k["p_learned"] for k in s["kcs"]], "misconceptions": [m["id"] for m in s["misconceptions"]]}
                                  for s in rep["skills"]],
                       "calibration": rep["calibration"], "answered": rep["answered"], "stop_reason": rep["stop_reason"]}}


def main():
    bank = Bank.from_files(ROOT / "seed_data/mastery/skills.json", ROOT / "seed_data/mastery/items.json")
    strong = {g["skill_id"]: {"mu0": 0.4, "sigma0": 0.9, "sources": []} for g in GOAL}
    runs = [scenario(bank, "strong", 0.85, 1, strong), scenario(bank, "mixed", 0.6, 2, {}),
            scenario(bank, "weak", 0.3, 3, {})]
    out = ROOT / "student_intelligence/tests/fixtures/mastery_parity.json"
    out.write_text(json.dumps({"bank_version": json.load(open(ROOT / "seed_data/mastery/items.json"))["version"], "runs": runs}, indent=1),
                   encoding="utf-8")
    for r in runs:
        print(r["name"], r["expect"]["decision"]["outcome"], r["expect"]["answered"], len(r["events"]))


if __name__ == "__main__":
    main()
