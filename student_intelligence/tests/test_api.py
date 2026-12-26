from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from sie.api import create_app
from sie.path import PathService

PROFILE = {"student_id": "S1", "goal_id": "software_developer", "self_declared_skills": {"programming": 0.7},
           "diagnostic_scores": [{"skill_id": "dsa", "score": 0.3, "n_items": 6}], "constraints": {"hours_per_week": 8}}


@pytest.fixture
def client():
    return TestClient(create_app(PathService()))


def test_full_flow(client):
    assert client.get("/health").json()["goals"] == ["data_analyst", "data_scientist", "scientific_computing", "software_developer"]
    v = client.post("/plans/generate", json={"profile": PROFILE, "trigger": "onboarding"}).json()
    assert v["version"] == 1 and v["trigger"] == "onboarding" and v["plan"]["path"]
    events = [{"student_id": "S1", "question_id": f"q{i}", "skill_id": "dsa", "correct": True, "timestamp": f"2026-12-25T10:0{i}:00Z"}
              for i in range(6)]
    assert client.post("/plans/S1/adapt", json={"events": events, "trigger": "practice"}).json()["version"] == 2
    assert client.get("/plans/S1/head").json()["reasons"]
    assert len(client.get("/plans/S1/versions").json()) == 2
    assert client.post("/plans/S1/what-if", json={"preset": "weak"}).json()["events"]
    assert client.get("/plans/S1/progress").json()["tests"]
    assert len(client.get("/plans/S1/schedule", params={"days": 14}).json()["calendar"]) == 14
    assert client.get("/plans").json()[0]["student_id"] == "S1"


def test_errors(client):
    assert client.get("/plans/nobody").status_code == 404
    assert client.post("/plans/generate", json={"profile": {**PROFILE, "goal_id": "astronaut"}}).status_code == 422
    client.post("/plans/generate", json={"profile": PROFILE})
    assert client.get("/plans/S1/schedule", params={"days": 500}).status_code == 422


def test_expired_sample_plan_is_removed_from_memory_and_disk(tmp_path):
    app_client = TestClient(create_app(PathService(store_dir=tmp_path)))
    sample = "9407dd14-7442-42c7-81ad-3c2c0511d775"
    for student in (sample, "S1"):
        assert app_client.post("/plans/generate", json={"profile": {**PROFILE, "student_id": student}}).status_code == 200

    assert app_client.delete(f"/plans/{sample}").status_code == 200
    assert app_client.delete(f"/plans/{sample}").status_code == 200
    assert app_client.get(f"/plans/{sample}").status_code == 404
    restarted = TestClient(create_app(PathService(store_dir=tmp_path)))
    assert restarted.get(f"/plans/{sample}").status_code == 404
    assert restarted.get("/plans/S1").status_code == 200
