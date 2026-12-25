from __future__ import annotations

import math
import random
from pathlib import Path

from . import irt
from .engine import (Bank, apply, can_start_check, check_next, diagnostic_next, diagnostic_report, evaluate_check, new_state,
                     practice_next)

ROOT = Path(__file__).resolve().parents[3]
PATH = [
    {"skill_id": "programming", "required_level": 0.7},
    {"skill_id": "probability_statistics", "required_level": 0.7},
    {"skill_id": "data_science_ml", "required_level": 0.7},
    {"skill_id": "dsa", "required_level": 0.7},
    {"skill_id": "math_calculus", "required_level": 0.7},
    {"skill_id": "linear_algebra_odes", "required_level": 0.7},
]


def load_bank() -> Bank:
    return Bank.from_files(ROOT / "seed_data/mastery/skills.json", ROOT / "seed_data/mastery/items.json")


def true_params(bank: Bank, rng: random.Random) -> dict:
    return {iid: (it["irt"]["a"] * math.exp(rng.gauss(0, 0.3)), it["irt"]["b"] + rng.gauss(0, 0.4), it["irt"]["c"])
            for iid, it in bank.items.items()}


def abilities(bank: Bank, rng: random.Random, centre: float = 0.0) -> dict:
    th = {}
    for g in PATH:
        pre = [th[p] for p in bank.skills[g["skill_id"]]["prerequisites"] if p in th]
        base = sum(pre) / len(pre) if pre else centre
        th[g["skill_id"]] = 0.6 * base + 0.4 * centre + rng.gauss(0, 0.8) if pre else centre + rng.gauss(0, 1.0)
    return th


def answer(item, theta, tp, rng: random.Random) -> dict:
    a, b, c = tp[item["item_id"]]
    correct = rng.random() < irt.p3pl(theta, a, b, c)
    mis = None
    if not correct:
        wrong = [o["misconception"] for o in item["options"] if not o["correct"]] or [None] + item.get("misconception_ids", [])
        mis = rng.choice(wrong)
        mis = None if mis == "careless" else mis
    p = irt.p3pl(theta, a, b, c)
    conf = "sure" if p > 0.8 else "unsure" if p > 0.4 else "guess"
    return {"correct": correct, "misconception": mis, "confidence": conf}


def run_diagnostic(bank, sid_student, theta, tp, rng, session="s1"):
    st = new_state(sid_student, [dict(g, name=g["skill_id"]) for g in PATH], {}, bank)
    apply(st, bank, {"type": "diagnostic_start", "session_id": session})
    seq = []
    while True:
        nx = diagnostic_next(st, bank)
        if nx["status"] != "question":
            apply(st, bank, {"type": "diagnostic_end", "reason": nx["stop_reason"]})
            break
        it = bank.items[nx["item_id"]]
        ans = answer(it, theta[it["skill_id"]], tp, rng)
        seq.append(nx["item_id"])
        apply(st, bank, {"type": "response", "item_id": nx["item_id"], "source": "diagnostic", "session_id": session,
                         "time_sec": 40, **ans})
    return st, seq


def experiment1(bank, n=1500, seed=25):
    rng = random.Random(seed)
    res = {"adaptive": {"correct": 0, "calls": 0, "items": 0, "weak_called_known": 0, "weak": 0, "clear_correct": 0, "clear": 0},
           "easy": {"correct": 0, "calls": 0, "items": 0, "weak_called_known": 0, "weak": 0}}
    for k in range(n):
        tp = true_params(bank, rng)
        th = abilities(bank, rng)
        st, seq = run_diagnostic(bank, f"stu{k}", th, tp, rng)
        res["adaptive"]["items"] += len(seq)
        rep = diagnostic_report(st, bank)
        for s in rep["skills"]:
            bar = irt.bar_for(0.7)
            truth = th[s["skill_id"]] > bar
            call = s["p_above"] >= 0.5
            res["adaptive"]["calls"] += 1
            res["adaptive"]["correct"] += int(call == truth)
            if abs(th[s["skill_id"]] - bar) > 0.3:
                res["adaptive"]["clear"] += 1
                res["adaptive"]["clear_correct"] += int(call == truth)
            if not truth:
                res["adaptive"]["weak"] += 1
                res["adaptive"]["weak_called_known"] += int(call)
        for g in PATH:
            sid = g["skill_id"]
            easy = sorted(bank.pool(sid, "diagnostic") + bank.pool(sid, "practice"), key=lambda i: (i["level"], i["item_id"]))[:4]
            right = sum(answer(i, th[sid], tp, rng)["correct"] for i in easy)
            res["easy"]["items"] += len(easy)
            truth = th[sid] > irt.bar_for(0.7)
            call = right >= 3
            res["easy"]["calls"] += 1
            res["easy"]["correct"] += int(call == truth)
            if not truth:
                res["easy"]["weak"] += 1
                res["easy"]["weak_called_known"] += int(call)
    out = {}
    for k, r in res.items():
        out[k] = {"accuracy": round(r["correct"] / r["calls"], 4), "items_per_student": round(r["items"] / n, 2),
                  "weak_skills_called_known": round(r["weak_called_known"] / max(1, r["weak"]), 4)}
        if "clear" in r:
            out[k]["accuracy_clear_cases"] = round(r["clear_correct"] / max(1, r["clear"]), 4)
    return {"students": n, "skills_per_student": len(PATH), **out}


def run_full(bank, k, theta_skill, sid, tp, rng, others=0.0):
    th = {g["skill_id"]: others for g in PATH}
    th[sid] = theta_skill
    st, _ = run_diagnostic(bank, f"stu{k}", th, tp, rng)
    for j in range(12):
        nx = practice_next(st, bank, sid)
        it = bank.items[nx["item_id"]]
        apply(st, bank, {"type": "response", "item_id": it["item_id"], "source": "practice", "session_id": "p",
                         "time_sec": 40, "hint": False, **answer(it, theta_skill, tp, rng)})
    n, rnd = 0, 1
    while True:
        apply(st, bank, {"type": "check_start", "session_id": f"c{rnd}", "skill_id": sid, "round": rnd})
        while True:
            nx = check_next(st, bank)
            if nx["status"] != "question":
                break
            it = bank.items[nx["item_id"]]
            apply(st, bank, {"type": "response", "item_id": it["item_id"], "source": "mastery", "session_id": f"c{rnd}",
                             "time_sec": 60, **answer(it, theta_skill, tp, rng)})
            n += 1
        apply(st, bank, {"type": "check_end"})
        dec = st["skills"][sid]["checks"][-1]["decision"]
        nxt = can_start_check(st, sid)
        if dec["outcome"] == "almost" and nxt["ok"] and nxt.get("round", 1) > rnd:
            rnd += 1
            continue
        return dec["outcome"] == "mastered", n


def naive(bank, sid, theta, tp, rng):
    easy = sorted(bank.pool(sid, "diagnostic") + bank.pool(sid, "practice"), key=lambda i: (i["level"], i["item_id"]))[:5]
    return sum(answer(i, theta, tp, rng)["correct"] for i in easy) >= 4


def experiment2(bank, per_point=200, seed=7):
    rng = random.Random(seed)
    sid = "probability_statistics"
    bar = irt.bar_for(0.7)
    rows = []
    for k in range(11):
        theta = -1.0 + 0.3 * k
        ours = nav = items = 0
        for j in range(per_point):
            tp = true_params(bank, rng)
            c, n = run_full(bank, k * 1000 + j, theta, sid, tp, rng, others=0.5)
            ours += c
            items += n
            nav += naive(bank, sid, theta, tp, rng)
        rows.append({"theta": round(theta, 2), "above_bar": theta > bar, "certified_rule": round(ours / per_point, 4),
                     "certified_naive": round(nav / per_point, 4), "check_items": round(items / per_point, 2)})
    return {"skill": sid, "bar": round(bar, 3), "students_per_point": per_point, "rows": rows}


def experiment3(bank, n=600, seed=11):
    rng = random.Random(seed)
    sid = "probability_statistics"
    bar = irt.bar_for(0.7)
    cert = {"rule": [0, 0], "naive": [0, 0]}
    below = {"rule": 0, "naive": 0, "total": 0}
    for j in range(n):
        theta = rng.gauss(0.6, 0.7)
        tp = true_params(bank, rng)
        c, _ = run_full(bank, 50000 + j, theta, sid, tp, rng, others=0.5)
        nv = naive(bank, sid, theta, tp, rng)
        for name, v in (("rule", c), ("naive", nv)):
            cert[name][0] += v
            cert[name][1] += v and theta <= bar
        if theta <= bar:
            below["total"] += 1
            below["rule"] += c
            below["naive"] += nv
    return {"students": n, "bar": round(bar, 3),
            "share_of_certified_below_bar": {k: round(v[1] / max(1, v[0]), 4) for k, v in cert.items()},
            "below_bar_students_certified": {k: round(below[k] / max(1, below["total"]), 4) for k in ("rule", "naive")}}


def experiment4(bank, seed=99):
    seqs = []
    for _ in range(3):
        rng = random.Random(seed)
        tp = true_params(bank, rng)
        th = abilities(bank, rng)
        _, seq = run_diagnostic(bank, "riya", th, tp, rng)
        seqs.append(seq)
    return {"runs": 3, "identical": all(s == seqs[0] for s in seqs), "items": len(seqs[0])}


def main():
    bank = load_bank()
    out = {"experiment1": experiment1(bank), "experiment2": experiment2(bank), "experiment3": experiment3(bank),
           "experiment4": experiment4(bank)}
    e1, e3 = out["experiment1"], out["experiment3"]
    md = ["# Mastery engine simulation", "", "Generated by `python -m sie.mastery_engine.simulate`.", "",
          "## Experiment 1: diagnostic", "", "| | Accuracy (above/below bar) | Items per student | Weak skills labelled known |",
          "|---|---|---|---|",
          f"| Adaptive (IRT + graph) | {e1['adaptive']['accuracy']:.1%} | {e1['adaptive']['items_per_student']} | {e1['adaptive']['weak_skills_called_known']:.1%} |",
          f"| Easy questions (4 per skill) | {e1['easy']['accuracy']:.1%} | {e1['easy']['items_per_student']} | {e1['easy']['weak_skills_called_known']:.1%} |",
          "", f"Adaptive accuracy on clear cases (true ability more than 0.3 from the bar): {e1['adaptive']['accuracy_clear_cases']:.1%}.", "",
          "## Experiment 2: certification by true ability", "", "| True θ | Above bar | Our rule certifies | Naive rule certifies | Check items |",
          "|---|---|---|---|---|"]
    md += [f"| {r['theta']} | {'yes' if r['above_bar'] else 'no'} | {r['certified_rule']:.1%} | {r['certified_naive']:.1%} | {r['check_items']} |"
           for r in out["experiment2"]["rows"]]
    md += ["", "## Experiment 3: post-practice population (θ ~ N(0.6, 0.7²))", "",
           f"Share of certified students who were below the bar: rule {e3['share_of_certified_below_bar']['rule']:.1%}, naive {e3['share_of_certified_below_bar']['naive']:.1%}.",
           f"Below-bar students certified: rule {e3['below_bar_students_certified']['rule']:.1%}, naive {e3['below_bar_students_certified']['naive']:.1%}.",
           "", f"## Experiment 4: re-run consistency", "", f"Identical item sequences over 3 runs: {out['experiment4']['identical']}.", ""]
    print("\n".join(md))


if __name__ == "__main__":
    main()
