from __future__ import annotations

from collections import deque
from datetime import date, timedelta
from typing import Literal, Optional

from pydantic import BaseModel, Field

REVIEW_OFFSETS = (1, 3, 7, 14)
REVIEW_MINUTES = 15
MAX_BLOCK = 60
MIN_BLOCK = 15
DROP_THRESHOLD = 0.05
DROP_WINDOW = 12
WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


class ResourceRef(BaseModel):
    resource_id: str
    title: str
    provider: str
    kind: str
    url: str
    level: str = ""
    hours: float = 0.0
    how_to_use: str = ""


class ScheduleTask(BaseModel):
    type: Literal["new", "revision"]
    item_id: str
    skill_id: str
    title: str
    minutes: int
    reason: str
    resources: list[ResourceRef] = Field(default_factory=list)
    topic_id: Optional[str] = None


class ScheduleDay(BaseModel):
    date: date
    weekday: str
    study_day: bool
    minutes: int
    tasks: list[ScheduleTask]


class Schedule(BaseModel):
    student_id: str
    start: date
    days: int
    hours_per_week: float
    minutes_per_study_day: int
    weeks: list[dict]
    calendar: list[ScheduleDay]
    unscheduled: list[dict] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


def mastery_drops(state, skills: list[str]) -> dict[str, tuple[float, float]]:
    out = {}
    for sid in skills:
        ss = state.skills.get(sid)
        if not ss or len(ss.mastery_trace) < 2:
            continue
        recent = ss.mastery_trace[-DROP_WINDOW:]
        peak = max(recent[:-1])
        if peak - recent[-1] >= DROP_THRESHOLD:
            out[sid] = (round(peak, 3), round(recent[-1], 3))
    return out


def _blocks(minutes: int) -> list[int]:
    out = []
    while minutes > 0:
        out.append(min(MAX_BLOCK, minutes))
        minutes -= MAX_BLOCK
    return out


def build_schedule(plan, start: date, days: int = 28, study_days: int = 6,
                   drops: dict[str, tuple[float, float]] | None = None) -> Schedule:
    drops = drops or {}
    weekly_cap = int(round(plan.hours_per_week * 60))
    per_day = (weekly_cap // study_days) // MIN_BLOCK * MIN_BLOCK
    per_day = max(per_day, MIN_BLOCK) if weekly_cap >= MIN_BLOCK else 0
    notes = [f"{plan.hours_per_week:g} hours a week over {study_days} study days, about {per_day} minutes a day.",
             "Each topic comes back for a short review after 1, 3, 7 and 14 days."]

    urgent: deque = deque()
    revision: deque = deque()
    new: deque = deque()
    for item in plan.self_study:
        for index, topic in enumerate(item.topics):
            blocks = _blocks(max(MIN_BLOCK, topic.minutes))
            for b, minutes in enumerate(blocks):
                task = {"item_id": item.item_id, "skill_id": item.skill_id, "title": f"{item.skill_name}: {topic.title}",
                        "minutes": minutes, "resources": item.resources, "topic_id": topic.topic_id, "review": False}
                if item.skill_id in drops:
                    before, now = drops[item.skill_id]
                    urgent.append({**task, "type": "revision", "reason":
                                   f"Your level in {item.skill_name} dropped from {before:.0%} to {now:.0%}, so this comes first."})
                elif item.kind == "revision":
                    revision.append({**task, "type": "revision",
                                     "reason": f"Your recent answers show {item.skill_name} needs revision."})
                else:
                    checks = item.action in ("assess", "reassess")
                    new.append({**task, "type": "new", "review": b == len(blocks) - 1 and not checks,
                                "reason": f"Checks your level in {item.skill_name}." if checks
                                else f"Next step for {item.skill_name} on your path."})

    reviews: list[dict] = []
    calendar: list[ScheduleDay] = []
    weeks: list[dict] = []
    used = 0
    for d in range(days):
        day = start + timedelta(days=d)
        if d % 7 == 0:
            used = 0
            weeks.append({"week": d // 7 + 1, "start": day.isoformat(), "end": (day + timedelta(days=6)).isoformat(),
                          "new_minutes": 0, "revision_minutes": 0, "cap_minutes": weekly_cap, "skills": []})
        study_day = d % 7 < study_days
        room = min(per_day, weekly_cap - used) if study_day else 0
        tasks: list[ScheduleTask] = []

        def add(task: dict, minutes: int, suffix: str = "") -> None:
            nonlocal room
            room -= minutes
            tasks.append(ScheduleTask(**{k: task[k] for k in ("type", "item_id", "skill_id", "reason", "resources", "topic_id")},
                                      title=task["title"] + suffix, minutes=minutes))

        def drain(queue: deque) -> None:
            while queue and room >= MIN_BLOCK:
                task = queue[0]
                if task["minutes"] > room:
                    part = room // MIN_BLOCK * MIN_BLOCK
                    add(task, part, " (part)")
                    queue[0] = {**task, "minutes": task["minutes"] - part}
                    return
                queue.popleft()
                add(task, task["minutes"])
                if task["review"]:
                    reviews.extend({**task, "type": "revision", "title": f"Review: {task['title']}", "offset": off,
                                    "due": day + timedelta(days=off), "studied": day} for off in REVIEW_OFFSETS)

        drain(urgent)
        for r in sorted((r for r in reviews if r["due"] <= day), key=lambda r: (r["due"], r["offset"], r["title"])):
            if room < REVIEW_MINUTES:
                break
            r["reason"] = f"Spaced review, {r['offset']} day{'s' if r['offset'] > 1 else ''} after you first study it."
            add(r, REVIEW_MINUTES)
            reviews.remove(r)
        drain(revision)
        drain(new)

        minutes = sum(t.minutes for t in tasks)
        used += minutes
        week = weeks[-1]
        week["new_minutes"] += sum(t.minutes for t in tasks if t.type == "new")
        week["revision_minutes"] += sum(t.minutes for t in tasks if t.type == "revision")
        week["skills"] += [s for s in dict.fromkeys(t.skill_id for t in tasks) if s not in week["skills"]]
        calendar.append(ScheduleDay(date=day, weekday=WEEKDAYS[day.weekday()], study_day=study_day, minutes=minutes, tasks=tasks))

    left: dict[str, dict] = {}
    for task in [*urgent, *revision, *new]:
        row = left.setdefault(task["item_id"], {"item_id": task["item_id"], "skill_id": task["skill_id"], "minutes": 0})
        row["minutes"] += task["minutes"]
    if left:
        notes.append("Some topics don't fit in this period and continue after it.")
    return Schedule(student_id=plan.student_id, start=start, days=days, hours_per_week=plan.hours_per_week,
                    minutes_per_study_day=per_day, weeks=weeks, calendar=calendar, unscheduled=list(left.values()), notes=notes)
