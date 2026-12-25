from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from .engine import (Bank, can_start_check, check_next, diagnostic_next, diagnostic_report, evaluate_check,
                     practice_next, practice_signals, priors_from_profile, replay, skill_summary)

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_DIR = Path(os.getenv("MASTERY_BANK_DIR", str(ROOT / "seed_data" / "mastery")))


class GoalSkill(BaseModel):
    skill_id: str
    name: Optional[str] = None
    required_level: float = Field(..., ge=0, le=1)
    weight: Optional[float] = None


class MasteryRequest(BaseModel):
    student_id: str
    goal_skills: list[GoalSkill]
    priors: Optional[dict[str, Any]] = None
    profile: Optional[dict[str, Any]] = None
    events: list[dict[str, Any]] = Field(default_factory=list)
    skill_id: Optional[str] = None


def _load_bank(path: Path) -> Bank:
    return Bank.from_files(path / "skills.json", path / "items.json")


def build_router() -> APIRouter:
    router = APIRouter(prefix="/mastery", tags=["mastery engine"])
    state = {"bank": None}

    def bank() -> Bank:
        if state["bank"] is None:
            try:
                state["bank"] = _load_bank(DEFAULT_DIR)
            except FileNotFoundError as e:
                raise HTTPException(503, f"item bank not found: {e}") from e
        return state["bank"]

    def rebuild(req: MasteryRequest):
        b = bank()
        goal = [g.model_dump(exclude_none=True) for g in req.goal_skills]
        priors = req.priors
        if priors is None and req.profile is not None:
            priors = priors_from_profile(req.profile, [g["skill_id"] for g in goal])
        try:
            return b, replay(req.student_id, goal, priors or {}, b, req.events)
        except KeyError as e:
            raise HTTPException(422, f"unknown id in events: {e}") from e

    def need_skill(req, st):
        if not req.skill_id or req.skill_id not in st["skills"]:
            raise HTTPException(422, "skill_id must be one of goal_skills")
        return req.skill_id

    @router.get("/bank/summary")
    def summary():
        b = bank()
        return {"skills": [{"skill_id": s["skill_id"], "name": s["name"], "kcs": len(s["kcs"]),
                            "misconceptions": len(s["misconceptions"]),
                            "items": {p: len(b.pool(s["skill_id"], p)) for p in ("diagnostic", "practice", "mastery")}}
                           for s in b.skills.values()], "items": len(b.items)}

    @router.post("/bank/reload")
    def reload():
        state["bank"] = None
        return summary()

    @router.post("/replay")
    def do_replay(req: MasteryRequest):
        b, st = rebuild(req)
        return {"diagnostic": diagnostic_report(st, b), "skills": [skill_summary(st, b, s) for s in st["order"]]}

    @router.post("/diagnostic/next")
    def diag_next(req: MasteryRequest):
        b, st = rebuild(req)
        return diagnostic_next(st, b)

    @router.post("/practice/next")
    def prac_next(req: MasteryRequest):
        b, st = rebuild(req)
        sid = need_skill(req, st)
        return {**practice_next(st, b, sid), "signals": practice_signals(st, b, sid)}

    @router.post("/check/next")
    def chk_next(req: MasteryRequest):
        b, st = rebuild(req)
        if st["active_check"] is None:
            sid = need_skill(req, st)
            return {"status": "not_started", **can_start_check(st, sid)}
        return check_next(st, b)

    @router.post("/check/evaluate")
    def chk_eval(req: MasteryRequest):
        b, st = rebuild(req)
        sid = need_skill(req, st)
        return evaluate_check(st, b, sid)

    return router
