from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest

from sie.path import CHECK_MINUTES, NotFound, PathRequest, PathService
from sie.schemas import AssessmentEvent

SEED = Path(__file__).resolve().parents[2] / "seed_data"
DEMOS = json.loads((SEED / "demo_students.json").read_text(encoding="utf-8"))["students"]
T0 = datetime(2026, 12, 25, tzinfo=timezone.utc)


def request(i=0, **changes) -> PathRequest:
    return PathRequest(profile={**DEMOS[i]["profile"], "student_id": "S1", **changes})


def answers(skill: str, pattern: str) -> list[AssessmentEvent]:
    return [AssessmentEvent(student_id="S1", question_id=f"q{skill}{i}", skill_id=skill, correct=c == "1", timestamp=T0 + timedelta(minutes=i))
            for i, c in enumerate(pattern)]


@pytest.fixture
def svc():
    return PathService()


@pytest.mark.parametrize("i", range(len(DEMOS)))
def test_every_demo_path_puts_prerequisites_first(svc, i):
    plan = svc.generate(request(i)).plan
    order = [s.skill_id for s in plan.path]
    for step in plan.path:
        for p in svc.kn.prereqs[step.skill_id]:
            assert order.index(p) < order.index(step.skill_id)
        assert step.topics and step.why.summary
        assert (step.status == "later") == bool(step.waiting_for) or step.status == "done"
    assert any(s.status == "now" for s in plan.path)


def test_missing_foundations_are_added(svc):
    steps = {s.skill_id: s for s in svc.generate(request(0)).plan.path}
    assert steps["math_calculus"].foundation and "Linear algebra" in steps["math_calculus"].why.summary
    assert not steps["programming"].foundation


def test_a_demonstrated_skill_is_done_and_gets_no_study(svc):
    svc.generate(request(1))
    plan = svc.adapt("S1", answers("programming", "1" * 12), "test").plan
    assert next(s for s in plan.path if s.skill_id == "programming").status == "done"
    assert not [i for i in plan.self_study if i.skill_id == "programming"]


def test_one_skill_never_gets_the_same_topics_twice(svc):
    for i in range(len(DEMOS)):
        study = [x for x in svc.generate(request(i)).plan.self_study if x.action not in ("assess", "reassess")]
        assert len({x.skill_id for x in study}) == len(study)


def test_adapting_makes_a_new_version_with_reasons(svc):
    svc.generate(request(0))
    v = svc.adapt("S1", answers("programming", "0" * 8), "test")
    assert v.version == 2 and v.diff["reasons"] and not v.diff["unchanged"]
    assert svc.latest("S1").version == 2


def test_what_if_does_not_save(svc):
    svc.generate(request(0))
    strong, weak = svc.what_if("S1", "strong"), svc.what_if("S1", "weak")
    assert strong["diff"]["readiness"][1] > weak["diff"]["readiness"][1]
    assert svc.latest("S1").version == 1


def test_goal_change_reports_skills_added_and_removed(svc):
    svc.generate(request(0))
    diff = svc.generate(request(0, goal_id="software_developer"), "goal").diff
    assert "optimization" in {x["skill_id"] for x in diff["skills"]["removed"]}


def test_schedule_respects_weekly_hours_and_reviews(svc):
    svc.generate(request(0))
    s = svc.schedule("S1", date(2026, 12, 25), 28, 6)
    for w in range(4):
        assert sum(d.minutes for d in s.calendar[w * 7:w * 7 + 7]) <= 600
        assert s.calendar[w * 7 + 6].minutes == 0
    titles = [t.title for d in s.calendar for t in d.tasks]
    assert any(t.startswith("Review: ") for t in titles)
    assert not any("Review" in t and "level check" in t for t in titles)
    assert any(t.topic_id for d in s.calendar for t in d.tasks)


def test_zero_hours_leaves_everything_unscheduled(svc):
    svc.generate(request(0, constraints={"hours_per_week": 0}))
    s = svc.schedule("S1", date(2026, 12, 25), 7, 6)
    assert sum(d.minutes for d in s.calendar) == 0 and s.unscheduled
    assert svc.latest("S1").plan.weeks_needed is None


def test_a_drop_in_level_is_scheduled_first(svc):
    svc.generate(request(0))
    svc.adapt("S1", answers("programming", "111111000000"), "test")
    s = svc.schedule("S1", date(2026, 12, 25), 7, 6)
    first = next(t for d in s.calendar for t in d.tasks)
    assert first.skill_id == "programming" and "dropped" in first.reason


def test_plans_survive_a_restart_and_reset(tmp_path):
    a = PathService(store_dir=tmp_path)
    a.generate(request(0))
    b = PathService(store_dir=tmp_path)
    assert b.latest("S1").plan.goal_id == "data_scientist" and b.student_ids() == ["S1"]
    assert b.reset() == 1
    with pytest.raises(NotFound):
        b.latest("S1")


def test_level_checks_are_short(svc):
    checks = [i for i in svc.generate(request(0)).plan.self_study if i.action == "assess"]
    assert checks and all(i.topics[0].minutes == CHECK_MINUTES for i in checks)


def test_goals_use_known_skills_and_lessons_match(svc):
    assert set(svc.lib.lessons) <= set(svc.kn.skills) and set(svc.lib.concepts) == set(svc.kn.skills)
    assert all(svc.lib.pick(s) for s in svc.kn.skills)


@pytest.mark.parametrize("skill_id", ["probability_statistics", "math_calculus", "linear_algebra_odes"])
def test_math_topics_keep_their_schedule_slots_and_link_to_lessons(svc, skill_id):
    earlier = svc.lib.concepts[skill_id]
    planned = svc.lib.topics(skill_id, skill_id)
    assert [(topic.title, topic.minutes) for topic in planned] == [
        (topic.title, topic.minutes) for topic in earlier
    ]
    assert all(topic.topic_id for topic in planned)
