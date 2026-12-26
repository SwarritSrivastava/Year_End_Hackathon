from __future__ import annotations

import os
from datetime import date
from typing import Literal, Optional
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .knowledge import KnowledgeError
from .mastery_engine.api import build_router
from .path import NotFound, PathRequest, PathService
from .schemas import AssessmentEvent


class AdaptBody(BaseModel):
    events: list[AssessmentEvent]
    trigger: str = "new_evidence"


class GenerateBody(PathRequest):
    trigger: str = "generate"


class WhatIfBody(BaseModel):
    preset: Literal["strong", "weak"]


def create_app(service: PathService | None = None) -> FastAPI:
    svc = service or PathService(store_dir=os.getenv("SIE_STORE_DIR"))
    app = FastAPI(title="Manabi skill engine", version="1.0.0", redoc_url=None)

    @app.exception_handler(NotFound)
    async def not_found(_: Request, exc: NotFound):
        return JSONResponse(status_code=404, content={"detail": f"no plan for student {exc.args[0]}"})

    @app.exception_handler(KnowledgeError)
    async def bad_knowledge(_: Request, exc: KnowledgeError):
        return JSONResponse(status_code=422, content={"detail": str(exc)})

    @app.exception_handler(ValueError)
    async def bad_value(_: Request, exc: ValueError):
        return JSONResponse(status_code=422, content={"detail": str(exc)})

    @app.get("/health")
    def health():
        return {"status": "ok", "kb_version": svc.kn.version, "skills": len(svc.kn.skills), "goals": sorted(svc.kn.goals),
                "students": len(svc.student_ids())}

    @app.get("/plans")
    def list_plans():
        out = []
        for sid in svc.student_ids():
            v = svc.latest(sid)
            out.append({"student_id": sid, "version": v.version, "trigger": v.trigger, "created_at": v.created_at,
                        "readiness": v.plan.readiness})
        return out

    @app.post("/plans/generate")
    def generate(body: GenerateBody):
        return svc.generate(PathRequest(profile=body.profile, assessment_events=body.assessment_events), body.trigger)

    @app.get("/plans/{sid}")
    def latest(sid: str):
        return svc.latest(sid)

    @app.delete("/plans/{sid}")
    def remove_plan(sid: UUID):
        svc.remove(str(sid))
        return {"ok": True}

    @app.get("/plans/{sid}/head")
    def head(sid: str):
        v = svc.latest(sid)
        return {"version": v.version, "trigger": v.trigger, "created_at": v.created_at, "readiness": v.plan.readiness,
                "reasons": (v.diff or {}).get("reasons", [])[:6]}

    @app.get("/plans/{sid}/versions")
    def versions(sid: str):
        return [{"version": v.version, "created_at": v.created_at, "trigger": v.trigger, "readiness": v.plan.readiness,
                 "diff": v.diff} for v in svc.versions(sid)]

    @app.post("/plans/{sid}/adapt")
    def adapt(sid: str, body: AdaptBody):
        return svc.adapt(sid, body.events, body.trigger)

    @app.post("/plans/{sid}/what-if")
    def what_if(sid: str, body: WhatIfBody):
        return svc.what_if(sid, body.preset)

    @app.get("/plans/{sid}/progress")
    def progress(sid: str):
        return svc.progress(sid)

    @app.get("/plans/{sid}/schedule")
    def schedule(sid: str, start: Optional[date] = None, days: int = 28, study_days: int = 6):
        if not 1 <= days <= 92 or not 1 <= study_days <= 7:
            raise HTTPException(422, "days must be 1 to 92 and study_days 1 to 7")
        return svc.schedule(sid, start or date.today(), days, study_days)

    @app.post("/admin/reset")
    def reset():
        return {"files_removed": svc.reset()}

    app.include_router(build_router())
    return app


app = create_app()
