from __future__ import annotations

import copy
import math
from datetime import datetime, timedelta, timezone

from . import irt

DIAG_MAX_ITEMS = 18
DIAG_BUDGET_SEC = 900
MAX_DIAG_SKILLS = 6
SKILL_MIN_ITEMS = 2
SKILL_MAX_ITEMS = 5
STOP_HI = 0.85
ABOVE_CALL = 0.75
STOP_LO = 0.15
SE_STOP = 0.30
INFER_WEIGHT = 0.5

W_PROCTORED = 1.0
W_PRACTICE = 0.0
W_PRACTICE_HINT = 0.0
GUESS_FACTOR = 0.5
LAMBDA_DAYS = 90.0

SPEED_FAST = 0.5
SPEED_SLOW = 2.0
SPEED_MIN_SEC = 5.0
SPEED_FAST_W = 1.25
SPEED_SLOW_RIGHT_W = 0.7
SPEED_SLOW_WRONG_W = 1.15
ITEM_TIME_CAP = 300.0

MISC_PRIOR = (1.0, 3.0)
MISC_ACTIVE = 0.5

BKT_SLIP = 0.10
BKT_LEARN = 0.15
BKT_MIN_GUESS = 0.05
READY_PL = 0.95
PRACTICE_COOLDOWN = 3
REVIEW_DAYS = [1, 3, 7, 21]

CHECK_MIN = 6
CHECK_MAX = 12
M1_P = 0.85
ALMOST_P = 0.70
CERT_PRACTICE_N = 10
RETENTION_DAYS = [14, 60]
CONF_VALUE = {"sure": 1.0, "unsure": 0.5, "guess": 0.0}


def _iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except ValueError:
        return None


class Bank:
    def __init__(self, skills: list[dict], items: list[dict]):
        self.skills = {s["skill_id"]: s for s in skills}
        self.items = {i["item_id"]: i for i in items}
        self.by_skill: dict[str, list[dict]] = {}
        for i in sorted(items, key=lambda x: x["item_id"]):
            self.by_skill.setdefault(i["skill_id"], []).append(i)
        self.misc_text = {m["id"]: m["text"] for s in skills for m in s["misconceptions"]}

    @classmethod
    def from_files(cls, skills_path, items_path) -> "Bank":
        import json
        with open(skills_path, encoding="utf-8") as f:
            skills = json.load(f)["skills"]
        with open(items_path, encoding="utf-8") as f:
            items = json.load(f)["items"]
        return cls(skills, items)

    def pool(self, skill_id: str, pool: str) -> list[dict]:
        return [i for i in self.by_skill.get(skill_id, []) if i["pool"] == pool]

    def kc_name(self, skill_id: str, kc_id: str) -> str:
        for k in self.skills.get(skill_id, {}).get("kcs", []):
            if k["kc_id"] == kc_id:
                return k["name"]
        return kc_id

    @staticmethod
    def item_misconceptions(item: dict) -> list[str]:
        if "misconception_ids" in item:
            return sorted(item["misconception_ids"])
        ids = [o["misconception"] for o in item["options"] + item.get("reason_options", [])
               if not o["correct"] and o["misconception"] not in (None, "careless")]
        return sorted(set(ids))


def priors_from_profile(profile: dict, skill_ids: list[str]) -> dict:
    out = {}
    claims = profile.get("self_declared_skills", {}) or {}
    for sid in skill_ids:
        src = []
        if sid in claims:
            s = 1 + 4 * float(claims[sid])
            src.append({"kind": "self_rating", "x": (s - 3) / 1.2, "r": irt.SELF_RELIABILITY, "label": "self-rating"})
        out[sid] = irt.profile_prior(src)
    return out


def new_state(student_id: str, goal_skills: list[dict], priors: dict, bank: Bank) -> dict:
    skills = {}
    for g in goal_skills:
        sid = g["skill_id"]
        pr = priors.get(sid) or irt.profile_prior([])
        skills[sid] = {
            "skill_id": sid, "name": g.get("name") or bank.skills.get(sid, {}).get("name", sid),
            "required_level": g["required_level"], "bar": irt.bar_for(g["required_level"]),
            "weight": g.get("weight", g["required_level"]),
            "covered": bool(bank.pool(sid, "diagnostic")),
            "prior": pr, "post": irt.normal_prior(pr["mu0"], pr["sigma0"]),
            "responses": [], "inferred": [],
            "diag": {"n": 0, "stopped": False, "stop_reason": None, "state": None, "last_kc": None, "l3_correct": False},
            "kc": None, "ready_seq": None, "misconceptions": {},
            "checks": [], "mastered": None, "practice_started": False,
        }
    return {"student_id": student_id, "order": [g["skill_id"] for g in goal_skills], "skills": skills,
            "prereq": {sid: list(bank.skills.get(sid, {}).get("prerequisites", [])) for sid in skills},
            "diagnostic": {"session_id": None, "status": "none", "answered": 0, "elapsed_sec": 0.0, "stop_reason": None,
                           "skills": []},
            "active_check": None, "calibration": {"sum": 0.0, "n": 0}, "seq": 0, "seen": [], "now": None}


def replay(student_id: str, goal_skills: list[dict], priors: dict, bank: Bank, events: list[dict]) -> dict:
    st = new_state(student_id, goal_skills, priors, bank)
    for ev in events:
        apply(st, bank, ev)
    return st


def apply(st: dict, bank: Bank, ev: dict) -> dict:
    st["seq"] += 1
    if ev.get("at"):
        st["now"] = ev["at"]
    t = ev["type"]
    if t == "diagnostic_start":
        _diag_start(st, bank, ev)
    elif t == "diagnostic_end":
        _diag_finish(st, ev.get("reason") or "ended")
    elif t == "response":
        _response(st, bank, ev)
    elif t == "check_start":
        _check_start(st, bank, ev)
    elif t == "check_end":
        _check_finish(st, bank)
    elif t == "retire_items":
        for iid in ev.get("item_ids", []):
            if iid not in st["seen"]:
                st["seen"].append(iid)
    return st


def _p(sk) -> float:
    return irt.prob_above(sk["post"], sk["bar"])


def _dependants(st, sid) -> list[str]:
    return [o for o in st["order"] if o != sid and sid in _prereqs(st, o)]


def _prereqs(st, sid) -> list[str]:
    return st["prereq"].get(sid, [])


def speed_of(source: str, ev: dict, expected_sec: float) -> str | None:
    t = float(ev.get("time_sec") or 0)
    if source == "practice" or t <= 0 or not expected_sec:
        return None
    r = t / expected_sec
    if r >= SPEED_SLOW:
        return "slow"
    if r <= SPEED_FAST and t >= SPEED_MIN_SEC and not ev.get("reopened") and ev.get("confidence") != "guess":
        return "fast"
    return "normal"


def speed_factor(speed: str | None, correct: bool) -> float:
    if speed == "fast":
        return SPEED_FAST_W if correct else 1.0
    if speed == "slow":
        return SPEED_SLOW_RIGHT_W if correct else SPEED_SLOW_WRONG_W
    return 1.0


def _weight(source: str, ev: dict) -> float:
    if source == "practice":
        w = W_PRACTICE_HINT if ev.get("hint") else W_PRACTICE
    else:
        w = W_PROCTORED
    if ev.get("correct") and ev.get("confidence") == "guess":
        w *= GUESS_FACTOR
    return w


def _decay(st, at: str | None) -> float:
    now, t = _iso(st.get("now")), _iso(at)
    if not now or not t:
        return 1.0
    days = max(0.0, (now - t).total_seconds() / 86400)
    return math.exp(-days / LAMBDA_DAYS)


def _seen(st) -> set:
    return set(st["seen"])


def _diag_start(st, bank, ev):
    d = st["diagnostic"]
    covered = [sid for sid in st["order"] if st["skills"][sid]["covered"]][:MAX_DIAG_SKILLS]
    d.update({"session_id": ev["session_id"], "status": "active", "answered": 0, "elapsed_sec": 0.0,
              "stop_reason": None, "skills": covered, "started_at": ev.get("at")})


def _diag_finish(st, reason):
    d = st["diagnostic"]
    if d["status"] != "active":
        return
    d["status"] = "finished"
    d["stop_reason"] = reason
    for sid in d["skills"]:
        sk = st["skills"][sid]
        if not sk["diag"]["stopped"]:
            sk["diag"]["stopped"] = True
            sk["diag"]["stop_reason"] = reason
            sk["diag"]["state"] = _classify(_p(sk), sk["diag"]["l3_correct"]) if sk["diag"]["n"] else "not_reached"


def _available(st, bank, sid, pool) -> list[dict]:
    seen = _seen(st)
    return [i for i in bank.pool(sid, pool) if i["item_id"] not in seen]


def diagnostic_next(st: dict, bank: Bank) -> dict:
    d = st["diagnostic"]
    if d["status"] != "active":
        return {"status": "stop", "stop_reason": d["stop_reason"] or "not_started"}
    if d["answered"] >= DIAG_MAX_ITEMS:
        return {"status": "stop", "stop_reason": "item_cap"}
    if d["elapsed_sec"] >= DIAG_BUDGET_SEC:
        return {"status": "stop", "stop_reason": "time_budget"}
    best, best_pri = None, -1.0
    for idx, sid in enumerate(d["skills"]):
        sk = st["skills"][sid]
        if sk["diag"]["stopped"] or not _available(st, bank, sid, "diagnostic"):
            continue
        p = _p(sk)
        dep = sum(1 for o in d["skills"] if sid in _prereqs(st, o))
        pri = sk["weight"] * irt.entropy2(p) * (1 + 0.5 * dep)
        if pri > best_pri + 1e-12:
            best, best_pri = sid, pri
    if best is None:
        return {"status": "stop", "stop_reason": "all_skills_decided"}
    sk = st["skills"][best]
    items = _available(st, bank, best, "diagnostic")
    mu = irt.mean(sk["post"])
    if sk["diag"]["n"] == 0:
        item = min(items, key=lambda i: (abs(i["irt"]["b"] - mu), i["item_id"]))
        codes = ["first_item_near_prior"]
    else:
        cands = items
        if _p(sk) >= ABOVE_CALL and not sk["diag"]["l3_correct"]:
            hi = [i for i in cands if i["level"] >= 3]
            cands = hi or cands
            codes = ["needs_level3_before_above"]
        else:
            codes = ["most_informative"]
        other = [i for i in cands if i["kc_ids"][0] != sk["diag"]["last_kc"]]
        cands = other or cands
        item = _seeded_pick(st, d["session_id"], d["answered"], cands, (mu + sk["bar"]) / 2)
    return {"status": "question", "item_id": item["item_id"], "skill_id": best, "reason_codes": codes,
            "why": why_text(bank, item), "priority": round(best_pri, 4)}


def _seeded_pick(st, session_id, step, cands, mu):
    ranked = sorted(cands, key=lambda i: (-round(irt.fisher(mu, i["irt"]["a"], i["irt"]["b"], i["irt"]["c"]), 12), i["item_id"]))
    top = ranked[:3]
    return top[irt.fnv1a(f"{st['student_id']}|{session_id}|{step}") % len(top)]


def why_text(bank: Bank, item: dict) -> str:
    kc = bank.kc_name(item["skill_id"], item["kc_ids"][0])
    sk = bank.skills.get(item["skill_id"], {}).get("name", item["skill_id"])
    ctx = " in a goal setting" if item.get("transfer") else ""
    return f"Checking {kc.lower()}{ctx} ({sk}, level: {item['level_name']})"


def _diag_after(st, bank, sid, item, correct):
    d = st["diagnostic"]
    sk = st["skills"][sid]
    dg = sk["diag"]
    dg["n"] += 1
    dg["last_kc"] = item["kc_ids"][0]
    if correct and item["level"] >= 3:
        dg["l3_correct"] = True
    d["answered"] += 1
    if dg["stopped"]:
        return
    p, se, n = _p(sk), irt.sd(sk["post"]), dg["n"]
    reason = None
    if n >= SKILL_MAX_ITEMS:
        reason = "item_cap"
    elif n >= SKILL_MIN_ITEMS and p >= ABOVE_CALL and dg["l3_correct"]:
        reason = "confident_above"
    elif n >= SKILL_MIN_ITEMS and p <= STOP_LO:
        reason = "confident_below"
    elif n >= SKILL_MIN_ITEMS and se < SE_STOP:
        reason = "precise"
    elif not _available(st, bank, sid, "diagnostic"):
        reason = "no_items"
    if reason:
        _stop_skill(st, sid, reason)
    if d["answered"] >= DIAG_MAX_ITEMS:
        _diag_finish(st, "item_cap")
    elif d["elapsed_sec"] >= DIAG_BUDGET_SEC:
        _diag_finish(st, "time_budget")
    elif all(st["skills"][s]["diag"]["stopped"] or not _available(st, bank, s, "diagnostic") for s in d["skills"]):
        _diag_finish(st, "all_skills_decided")


def _classify(p, l3_correct=True):
    return "above_bar" if p >= ABOVE_CALL and l3_correct else "below_bar" if p <= STOP_LO else "uncertain"


def _stop_skill(st, sid, reason, inferred_from=None):
    sk = st["skills"][sid]
    dg = sk["diag"]
    dg["stopped"] = True
    dg["stop_reason"] = reason
    p = _p(sk)
    dg["state"] = ("inferred_above" if p >= STOP_HI else "inferred_below") if inferred_from else _classify(p, dg["l3_correct"])
    if inferred_from:
        sk["inferred"].append(inferred_from)
    if dg["state"] in ("above_bar", "below_bar"):
        _infer_from(st, sid)


def _infer_from(st, sid):
    sk = st["skills"][sid]
    mu, sigma = irt.mean(sk["post"]), irt.sd(sk["post"])
    targets = _prereqs(st, sid) if sk["diag"]["state"] == "above_bar" else _dependants(st, sid)
    for q in targets:
        if q not in st["diagnostic"]["skills"]:
            continue
        qs = st["skills"][q]
        mq = irt.mean(qs["post"])
        if (sk["diag"]["state"] == "above_bar" and mq < mu) or (sk["diag"]["state"] == "below_bar" and mq > mu):
            qs["post"] = irt.pseudo_evidence(qs["post"], mu, sigma, INFER_WEIGHT)
            if qs["diag"]["n"] == 0 and not qs["diag"]["stopped"]:
                pq = _p(qs)
                if pq >= STOP_HI or pq <= STOP_LO:
                    _stop_skill(st, q, "inferred", inferred_from=sid)


def _response(st, bank, ev):
    item = bank.items.get(ev["item_id"])
    if not item or item["skill_id"] not in st["skills"]:
        return
    sid = item["skill_id"]
    sk = st["skills"][sid]
    src = ev["source"]
    correct = bool(ev["correct"])
    if src in ("practice", "test") and sk["kc"] is None:
        _seed_kcs(sk, bank)
    speed = speed_of(src, ev, item.get("expected_time_sec") or 0)
    w = _weight(src, ev) * speed_factor(speed, correct) * _decay(st, ev.get("at"))
    sk["post"] = irt.update(sk["post"], item["irt"]["a"], item["irt"]["b"], item["irt"]["c"], correct, w)
    rec = {"item_id": item["item_id"], "source": src, "session_id": ev.get("session_id"), "correct": correct,
           "hint": bool(ev.get("hint")), "confidence": ev.get("confidence"), "misconception": ev.get("misconception"),
           "level": item["level"], "kc_ids": item["kc_ids"], "transfer": item.get("transfer", False),
           "format": item.get("format", "mcq"), "seq": st["seq"], "at": ev.get("at"), "speed": speed,
           "time_sec": float(ev.get("time_sec") or 0), "expected_sec": item.get("expected_time_sec") or 0}
    sk["responses"].append(rec)
    if item["item_id"] not in st["seen"]:
        st["seen"].append(item["item_id"])
    _misconceptions(sk, item, ev)
    if ev.get("confidence") in CONF_VALUE:
        st["calibration"]["sum"] += (CONF_VALUE[ev["confidence"]] - (1.0 if correct else 0.0)) ** 2
        st["calibration"]["n"] += 1
    if src == "diagnostic" and st["diagnostic"]["status"] == "active":
        st["diagnostic"]["elapsed_sec"] += min(float(ev.get("time_sec") or 0), ITEM_TIME_CAP)
        _diag_after(st, bank, sid, item, correct)
    elif src == "practice":
        sk["practice_started"] = True
        _bkt(sk, item, correct, bool(ev.get("hint")), ev.get("at"))
        practisable = {k for i in bank.pool(sid, "practice") for k in i["kc_ids"]}
        if sk["ready_seq"] is None and all(k["p"] >= READY_PL for kid, k in sk["kc"].items() if kid in practisable):
            sk["ready_seq"] = st["seq"]
    elif src == "test":
        _bkt(sk, item, correct, False, ev.get("at"))
        testable = {k for i in bank.pool(sid, "practice") + bank.pool(sid, "diagnostic") for k in i["kc_ids"]}
        if sk["ready_seq"] is None and all(k["p"] >= READY_PL for kid, k in sk["kc"].items() if kid in testable):
            sk["ready_seq"] = st["seq"]
    elif src == "mastery" and st["active_check"] and st["active_check"]["skill_id"] == sid:
        st["active_check"]["responses"].append(len(sk["responses"]) - 1)


def _misconceptions(sk, item, ev):
    picked = ev.get("misconception")
    for m in Bank.item_misconceptions(item):
        ab = sk["misconceptions"].setdefault(m, list(MISC_PRIOR))
        if picked == m:
            ab[0] += 2.0 if ev.get("confidence") == "sure" else 1.0
        else:
            ab[1] += 1.0


def active_misconceptions(sk) -> list[str]:
    return sorted([m for m, (a, b) in sk["misconceptions"].items() if a / (a + b) >= MISC_ACTIVE],
                  key=lambda m: (-sk["misconceptions"][m][0] / sum(sk["misconceptions"][m]), m))


def _seed_kcs(sk, bank):
    mu, sigma = irt.mean(sk["post"]), max(irt.sd(sk["post"]), 1e-6)
    p0 = min(0.99, max(0.01, irt.phi((mu - sk["bar"]) / sigma)))
    sk["kc"] = {k["kc_id"]: {"p": p0, "p0": p0, "n": 0, "correct": 0, "hist": [], "wrong_streak": 0, "learned_at": None}
                for k in bank.skills.get(sk["skill_id"], {}).get("kcs", [])}


def _bkt(sk, item, correct, hint, at):
    g = max(item["irt"]["c"], BKT_MIN_GUESS)
    for kc_id in item["kc_ids"]:
        k = sk["kc"].get(kc_id)
        if k is None:
            continue
        p = k["p"]
        if correct:
            post = p * (1 - BKT_SLIP) / (p * (1 - BKT_SLIP) + (1 - p) * g)
            if hint:
                post = (p + post) / 2
        else:
            post = p * BKT_SLIP / (p * BKT_SLIP + (1 - p) * (1 - g))
        k["p"] = min(0.9999, max(0.0001, post + (1 - post) * BKT_LEARN))
        k["n"] += 1
        k["correct"] += int(correct)
        k["hist"].append([item["level"], correct, hint])
        k["wrong_streak"] = 0 if correct else k["wrong_streak"] + 1
        if k["p"] >= READY_PL and not k["learned_at"]:
            k["learned_at"] = at


def kc_view(st: dict, bank: Bank, sid: str) -> dict:
    sk = st["skills"][sid]
    if sk["kc"] is None:
        tmp = copy.deepcopy(sk)
        _seed_kcs(tmp, bank)
        return tmp["kc"]
    return sk["kc"]


def _practice_target(practised: list, base_p: float) -> int:
    if not practised:
        return 1 if base_p < 0.3 else 2 if base_p < 0.6 else 3
    r = practised[-1]
    step = 0 if (r["correct"] and r["hint"]) else 1 if r["correct"] else -1
    return max(1, min(5, r["level"] + step))


def practice_next(st: dict, bank: Bank, sid: str) -> dict:
    sk = st["skills"][sid]
    items = bank.pool(sid, "practice")
    if not items:
        return {"status": "none", "reason": "no_practice_items"}
    kcs = kc_view(st, bank, sid)
    kc_list = bank.skills.get(sid, {}).get("kcs", [])
    order = [x["kc_id"] for x in kc_list]
    known = [i for i in items if any(k in kcs for k in i["kc_ids"])] or items
    mu = irt.mean(sk["post"])
    practised = [r for r in sk["responses"] if r["source"] == "practice"]
    count = {}
    for r in practised:
        count[r["item_id"]] = count.get(r["item_id"], 0) + 1
    base_p = min((k["p0"] for k in kcs.values()), default=0.5)
    target = _practice_target(practised, base_p)
    prev = practised[-1] if practised else None
    unseen = [i for i in known if i["item_id"] not in count]
    repeat = not unseen
    if repeat:
        cool = min(PRACTICE_COOLDOWN, len(known) - 1)
        recent = {r["item_id"] for r in practised[-cool:]} if cool > 0 else set()
        open_items = [i for i in known if i["item_id"] not in recent] or known
    else:
        open_items = unseen

    def need(i):
        ps = [(kcs[k]["p"], order.index(k) if k in order else 99) for k in i["kc_ids"] if k in kcs]
        return min(ps) if ps else (1.0, 99)

    def rank(cands):
        up = prev is None or prev["correct"]
        return sorted(cands, key=lambda i: (count.get(i["item_id"], 0), abs(i["level"] - target),
                                            (i["level"] < target) if up else (i["level"] > target),
                                            round(need(i)[0], 9), need(i)[1],
                                            round(abs(irt.p3pl(mu, i["irt"]["a"], i["irt"]["b"], i["irt"]["c"]) - 0.8), 9),
                                            i["item_id"]))

    def level_note(it):
        lv = it["level"]
        if prev is None:
            return f"starting at L{lv} from your estimate"
        if prev["correct"] and prev["hint"]:
            return f"staying near L{prev['level']}: the last one needed a hint (this one is L{lv})"
        if prev["correct"]:
            return (f"last one right, so a step harder: L{lv}" if lv > prev["level"]
                    else f"last one right, but no harder question is left here: L{lv}")
        return (f"last one wrong, so a step easier: L{lv}" if lv < prev["level"]
                else f"last one wrong, but no easier question is left here: L{lv}")

    pool_info = {"target_level": target, "seen": len(count), "pool_size": len(known), "repeat": repeat}
    repeat_note = (f" You have seen all {len(known)} practice questions for this skill, so this one is a repeat."
                   if repeat else "")

    for m in active_misconceptions(sk):
        rep = [i for i in open_items if i.get("targets_misconception") == m]
        if rep:
            it = rank(rep)[0]
            return {"status": "question", "item_id": it["item_id"], "mode": "repair", "misconception": m,
                    "why": f"Repairing a pattern in your answers: {bank.misc_text.get(m, m).lower()} ({level_note(it)}).{repeat_note}",
                    **pool_info}
    it = rank(open_items)[0]
    kid = min((k for k in it["kc_ids"] if k in kcs), key=lambda k: (kcs[k]["p"], order.index(k) if k in order else 99),
              default=it["kc_ids"][0])
    weakest = min(kcs, key=lambda k: (kcs[k]["p"], order.index(k) if k in order else 99), default=kid)
    name = bank.kc_name(sid, kid).lower()
    why = (f"Practising {name}, your weakest part of this skill" if kid == weakest else f"Practising {name}")
    return {"status": "question", "item_id": it["item_id"], "mode": "weakest_kc", "kc_id": kid, "unlocked_level": target,
            "why": f"{why} ({level_note(it)}).{repeat_note}", **pool_info}


def practice_signals(st: dict, bank: Bank, sid: str) -> list[dict]:
    sk = st["skills"][sid]
    out = []
    if sk["kc"]:
        for kid, k in sk["kc"].items():
            if k["wrong_streak"] >= 3:
                out.append({"signal": "struggle", "kc_id": kid, "text": f"3 wrong in a row on {bank.kc_name(sid, kid).lower()}",
                            "action": "insert the prerequisite or a lower-level resource"})
    pr = [r for r in sk["responses"] if r["source"] == "practice"]
    if len(pr) >= 4 and sum(1 for r in pr if r["hint"]) / len(pr) > 0.5:
        out.append({"signal": "struggle", "text": "hints used on more than half of the practice", "action": "insert a lower-level resource"})
    for m in active_misconceptions(sk):
        tried = sum(1 for r in pr if bank.items[r["item_id"]].get("targets_misconception") == m)
        if tried >= 2:
            out.append({"signal": "stuck_misconception", "misconception": m, "text": bank.misc_text.get(m, m),
                        "action": "switch the resource type (worked text ↔ video)"})
    cal = calibration(st)
    if cal is not None and cal > 0.25:
        out.append({"signal": "overconfidence", "text": f"calibration score {cal:.2f}", "action": "add self-explanation prompts"})
    return out


def is_ready(st, sid) -> bool:
    sk = st["skills"][sid]
    return sk["ready_seq"] is not None or sk["diag"]["state"] == "above_bar"


def review_due(sk) -> list[dict]:
    out = []
    for kid, k in (sk["kc"] or {}).items():
        t = _iso(k["learned_at"])
        if t:
            out.append({"kc_id": kid, "due": [(t + timedelta(days=d)).date().isoformat() for d in REVIEW_DAYS]})
    return out


def can_start_check(st: dict, sid: str) -> dict:
    sk = st["skills"][sid]
    if sk["mastered"]:
        return {"ok": False, "reason": "Already mastered."}
    if not sk["covered"]:
        return {"ok": False, "reason": "No checked questions for this skill yet."}
    last = sk["checks"][-1] if sk["checks"] else None
    if last and last.get("decision", {}).get("outcome") == "almost" and last.get("second_round_possible"):
        return {"ok": True, "round": last["round"] + 1, "reason": "Second round on the condition that failed."}
    if last and last.get("decision"):
        if sk["ready_seq"] is not None and sk["ready_seq"] > last["end_seq"]:
            return {"ok": True, "round": 1}
        return {"ok": False, "reason": "Pass a topic test on this skill again; then the skill check reopens."}
    if is_ready(st, sid):
        return {"ok": True, "round": 1}
    return {"ok": False, "reason": "Unlocks when you pass the topic tests for this skill."}


def _check_start(st, bank, ev):
    sid = ev["skill_id"]
    sk = st["skills"][sid]
    st["active_check"] = {"session_id": ev["session_id"], "skill_id": sid, "round": ev.get("round", 1), "responses": [],
                          "start_seq": st["seq"]}


def _check_finish(st, bank):
    chk = st["active_check"]
    if not chk:
        return
    sk = st["skills"][chk["skill_id"]]
    dec = evaluate_check(st, bank, chk["skill_id"])
    chk["decision"] = dec
    chk["end_seq"] = st["seq"]
    remaining = [i for i in bank.pool(chk["skill_id"], "mastery") if i["item_id"] not in _seen(st)]
    chk["second_round_possible"] = dec["outcome"] == "almost" and chk["round"] == 1 and bool(remaining)
    sk["checks"].append(chk)
    if dec["outcome"] == "mastered":
        sk["mastered"] = {"at": st.get("now"), "evidence": dec["evidence"],
                          "retention_due": [(_iso(st.get("now")) + timedelta(days=d)).date().isoformat()
                                            for d in RETENTION_DAYS] if _iso(st.get("now")) else []}
    st["active_check"] = None


def cert_posterior(st: dict, bank: Bank, sid: str) -> tuple[list[float], dict]:
    sk = st["skills"][sid]
    post = irt.normal_prior(0.0, 1.0)
    from_practice = []
    if sk["ready_seq"] is not None:
        from_practice = [r for r in sk["responses"] if r["source"] == "practice" and not r["hint"] and r["seq"] >= sk["ready_seq"]][-CERT_PRACTICE_N:]
    used = {"diagnostic": 0, "mastery": 0, "practice": len(from_practice)}
    keep = {id(r) for r in from_practice}
    for r in sk["responses"]:
        if r["source"] in ("diagnostic", "mastery"):
            w = W_PROCTORED * (GUESS_FACTOR if r["correct"] and r["confidence"] == "guess" else 1.0)
            w *= speed_factor(r.get("speed"), r["correct"])
            used[r["source"]] += 1
        elif id(r) in keep:
            w = W_PRACTICE * (GUESS_FACTOR if r["correct"] and r["confidence"] == "guess" else 1.0)
        else:
            continue
        it = bank.items[r["item_id"]]["irt"]
        post = irt.update(post, it["a"], it["b"], it["c"], r["correct"], w * _decay(st, r["at"]))
    return post, used


def evaluate_check(st: dict, bank: Bank, sid: str) -> dict:
    sk = st["skills"][sid]
    post, used = cert_posterior(st, bank, sid)
    p = irt.prob_above(post, sk["bar"])
    proct = [r for r in sk["responses"] if r["source"] in ("diagnostic", "mastery")]
    kcs = bank.skills.get(sid, {}).get("kcs", [])
    missing_kc = [k for k in kcs if not any(r["correct"] and r["level"] >= 2 and k["kc_id"] in r["kc_ids"] for r in proct)]
    l3 = any(r["correct"] and r["level"] >= 3 for r in proct)
    transfer = any(r["correct"] and r["transfer"] for r in proct)
    live = active_misconceptions(sk)
    m4_applicable = any(i.get("format") == "short_answer" for i in bank.pool(sid, "mastery"))
    m4_pass = (not m4_applicable) or any(r["correct"] and r.get("format") == "short_answer" and r["source"] == "mastery"
                                         for r in sk["responses"])
    conds = [
        {"id": "M1", "label": "Ability is above the bar with high probability", "test": f"P(θ > θ*) = {p:.2f} (needs ≥ {M1_P})",
         "pass": p >= M1_P},
        {"id": "M2", "label": "All of the skill was tested, at depth",
         "test": "every KC correct at L2+, one correct at L3+, one correct transfer item", "pass": not missing_kc and l3 and transfer},
        {"id": "M3", "label": "No live misconception", "test": "no misconception with α/(α+β) ≥ 0.5", "pass": not live},
        {"id": "M4", "label": "Open answer meets the rubric",
         "test": "a written explanation in the check meets its rubric" if m4_applicable
         else "not applicable: this check has no open-answer item",
         "pass": m4_pass, "applicable": m4_applicable},
    ]
    reasons = []
    if p < M1_P:
        reasons.append(f"Your tested answers give a {p:.0%} chance of being above the bar; the rule needs {M1_P:.0%}.")
    for k in missing_kc:
        reasons.append(f"No correct proctored answer yet on {k['name'].lower()} at level 2 or above.")
    if not l3:
        reasons.append("No correct answer yet on a 'choose' (level 3) or harder question.")
    if not transfer:
        reasons.append("No correct transfer item in the goal context yet.")
    for m in live:
        reasons.append(f"A misconception is still live: {bank.misc_text.get(m, m).lower()}.")
    if not m4_pass:
        reasons.append("No written explanation in a mastery check has met its rubric yet.")
    fails = sum(1 for c in conds if not c["pass"])
    outcome = "mastered" if fails == 0 else "almost" if p >= ALMOST_P and fails == 1 else "not_yet"
    targets = [k["kc_id"] for k in missing_kc] + live
    return {"skill_id": sid, "outcome": outcome, "p_above": round(p, 4), "theta": round(irt.mean(post), 4),
            "se": round(irt.sd(post), 4), "conditions": conds, "reasons": reasons, "next_targets": targets,
            "evidence": used}


def check_next(st: dict, bank: Bank) -> dict:
    chk = st["active_check"]
    if not chk:
        return {"status": "stop", "stop_reason": "no_check"}
    sid = chk["skill_id"]
    sk = st["skills"][sid]
    n = len(chk["responses"])
    avail = [i for i in bank.pool(sid, "mastery") if i["item_id"] not in _seen(st)]
    if n >= CHECK_MAX or not avail:
        return {"status": "stop", "stop_reason": "item_cap" if avail else "pool_used"}
    post, _ = cert_posterior(st, bank, sid)
    p = irt.prob_above(post, sk["bar"])
    ev = evaluate_check(st, bank, sid)
    if n >= CHECK_MIN and (ev["outcome"] == "mastered" or p <= STOP_LO):
        return {"status": "stop", "stop_reason": "decided"}
    proct = [r for r in sk["responses"] if r["source"] in ("diagnostic", "mastery")]
    missing = [k["kc_id"] for k in bank.skills.get(sid, {}).get("kcs", [])
               if not any(r["correct"] and r["level"] >= 2 and k["kc_id"] in r["kc_ids"] for r in proct)]
    mu = irt.mean(post)
    explain = [i for i in avail if i.get("format") == "short_answer"]
    rest = [i for i in avail if i.get("format") != "short_answer"]
    asked_explain = any(sk["responses"][j].get("format") == "short_answer" for j in chk["responses"])
    want_explain = bool(explain) and not asked_explain and not ev["conditions"][3]["pass"]
    if not rest and not want_explain:
        return {"status": "stop", "stop_reason": "pool_used"}
    cands, code = rest, "most_informative"
    cover = [i for i in rest if i["level"] >= 2 and set(i["kc_ids"]) & set(missing)]
    if want_explain and (n >= 2 or not rest):
        cands, code = explain, "explain"
    elif cover:
        cands, code = cover, "cover_kc"
    elif mu > sk["bar"] and not any(r["correct"] and r["transfer"] for r in proct) and any(i["transfer"] for i in rest):
        cands, code = [i for i in rest if i["transfer"]], "transfer"
    elif not any(r["correct"] and r["level"] >= 3 for r in proct) and any(i["level"] >= 3 for i in rest):
        cands, code = [i for i in rest if i["level"] >= 3], "depth"
    item = _seeded_pick(st, chk["session_id"], n, cands, mu)
    return {"status": "question", "item_id": item["item_id"], "reason_codes": [code], "why": why_text(bank, item)}


STATE_LABEL = {"above_bar": "Above the bar", "below_bar": "Below the bar", "uncertain": "Uncertain",
               "inferred_above": "Inferred above (not tested)", "inferred_below": "Inferred below (not tested)",
               "not_reached": "Not reached", "not_covered": "No questions yet"}


def calibration(st) -> float | None:
    c = st["calibration"]
    return round(c["sum"] / c["n"], 4) if c["n"] else None


def skill_summary(st: dict, bank: Bank, sid: str) -> dict:
    sk = st["skills"][sid]
    mu, se = irt.mean(sk["post"]), irt.sd(sk["post"])
    p = _p(sk)
    counts = {"diagnostic": 0, "practice": 0, "mastery": 0, "test": 0}
    for r in sk["responses"]:
        counts[r["source"]] = counts.get(r["source"], 0) + 1
    last_check = sk["checks"][-1]["decision"] if sk["checks"] else None
    if sk["mastered"]:
        status = "mastered"
    elif last_check:
        status = "check_" + last_check["outcome"]
    elif sk["ready_seq"] is not None:
        status = "ready"
    elif sk["practice_started"]:
        status = "practising"
    elif sk["diag"]["state"]:
        status = sk["diag"]["state"]
    else:
        status = "not_covered" if not sk["covered"] else "not_tested"
    kcs = kc_view(st, bank, sid)
    return {
        "skill_id": sid, "name": sk["name"], "required_level": sk["required_level"], "bar": round(sk["bar"], 4),
        "theta": round(mu, 4), "se": round(se, 4), "p_above": round(p, 4), "mastery": round(irt.phi(mu), 4),
        "diag_state": sk["diag"]["state"], "status": status, "inferred_from": sk["inferred"],
        "evidence": {"tested": counts["diagnostic"] + counts["mastery"] + counts["test"], "practice": counts["practice"],
                     "prior_sources": [s["label"] for s in sk["prior"]["sources"]]},
        "misconceptions": [{"id": m, "text": bank.misc_text.get(m, m),
                            "belief": round(sk["misconceptions"][m][0] / sum(sk["misconceptions"][m]), 4)}
                           for m in active_misconceptions(sk)],
        "kcs": [{"kc_id": k["kc_id"], "name": k["name"], "p_learned": round(kcs[k["kc_id"]]["p"], 4)}
                for k in bank.skills.get(sid, {}).get("kcs", [])],
        "ready": is_ready(st, sid), "last_check": last_check, "mastered": sk["mastered"],
        "review_due": review_due(sk),
    }


PLAN_ACTION = {"above_bar": "skip", "inferred_above": "skip", "uncertain": "practice", "below_bar": "foundation",
               "inferred_below": "foundation", "not_reached": "assess", "not_covered": "assess", None: "assess"}


def diagnostic_report(st: dict, bank: Bank) -> dict:
    skills = []
    for sid in st["order"]:
        s = skill_summary(st, bank, sid)
        state = st["skills"][sid]["diag"]["state"] or ("not_covered" if not st["skills"][sid]["covered"] else "not_reached")
        s["state"] = state
        s["plan_action"] = PLAN_ACTION.get(state, "assess")
        s["items_used"] = st["skills"][sid]["diag"]["n"]
        skills.append(s)
    return {"session_id": st["diagnostic"]["session_id"], "status": st["diagnostic"]["status"],
            "stop_reason": st["diagnostic"]["stop_reason"], "answered": st["diagnostic"]["answered"],
            "elapsed_sec": round(st["diagnostic"]["elapsed_sec"]), "calibration": calibration(st), "skills": skills}
