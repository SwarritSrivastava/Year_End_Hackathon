from __future__ import annotations

import json
from pathlib import Path

from .schemas import BKTParams, GoalDef, KnowledgeBase, SkillDef


class KnowledgeError(ValueError):
    pass


class Knowledge:
    def __init__(self, kb: KnowledgeBase):
        self.kb = kb
        self.skills: dict[str, SkillDef] = {s.skill_id: s for s in kb.skills}
        self.goals: dict[str, GoalDef] = {g.goal_id: g for g in kb.goals}
        self.prereqs: dict[str, list[str]] = {s.skill_id: list(s.prerequisites) for s in kb.skills}
        self.dependents: dict[str, list[str]] = {sid: [] for sid in self.skills}
        for sid, ps in self.prereqs.items():
            for p in ps:
                self.dependents.setdefault(p, []).append(sid)
        self.equiv_to: dict[str, list] = {}
        for e in kb.equivalences:
            self.equiv_to.setdefault(e.to_skill, []).append(e)
        self.validate()

    @property
    def version(self) -> str:
        return self.kb.version

    @classmethod
    def from_file(cls, path: str | Path) -> "Knowledge":
        return cls(KnowledgeBase.model_validate(json.loads(Path(path).read_text(encoding="utf-8"))))

    @classmethod
    def from_seed(cls, seed_dir: str | Path) -> "Knowledge":
        root = Path(seed_dir)
        skills = json.loads((root / "mastery" / "skills.json").read_text(encoding="utf-8"))
        goals = json.loads((root / "goals.json").read_text(encoding="utf-8"))
        return cls(KnowledgeBase.model_validate({
            "version": f"{skills['version']}/{goals['version']}",
            "skills": [{k: s[k] for k in ("skill_id", "name", "description", "prerequisites")} for s in skills["skills"]],
            "goals": [{k: g[k] for k in ("goal_id", "name", "requirements")} for g in goals["goals"]],
        }))

    def validate(self) -> None:
        errors = []
        for sid, ps in self.prereqs.items():
            for p in ps:
                if p not in self.skills:
                    errors.append(f"skill {sid}: unknown prerequisite {p}")
        for g in self.kb.goals:
            for r in g.requirements:
                if r.skill_id not in self.skills:
                    errors.append(f"goal {g.goal_id}: unknown skill {r.skill_id}")
        for e in self.kb.equivalences:
            if e.from_skill not in self.skills or e.to_skill not in self.skills:
                errors.append(f"equivalence {e.from_skill}->{e.to_skill}: unknown skill")
        cycle = self._find_cycle()
        if cycle:
            errors.append("prerequisite cycle: " + " -> ".join(cycle))
        if errors:
            raise KnowledgeError("; ".join(errors))

    def _find_cycle(self) -> list[str] | None:
        WHITE, GREY, BLACK = 0, 1, 2
        color = {s: WHITE for s in self.skills}
        stack: list[str] = []

        def dfs(u: str) -> list[str] | None:
            color[u] = GREY
            stack.append(u)
            for v in self.prereqs.get(u, []):
                if color.get(v) == GREY:
                    return stack[stack.index(v):] + [v]
                if color.get(v) == WHITE:
                    c = dfs(v)
                    if c:
                        return c
            stack.pop()
            color[u] = BLACK
            return None

        for s in sorted(self.skills):
            if color[s] == WHITE:
                c = dfs(s)
                if c:
                    return c
        return None

    def bkt_params(self, skill_id: str) -> BKTParams:
        s = self.skills.get(skill_id)
        return s.bkt if (s and s.bkt) else self.kb.default_bkt

    def skill_name(self, skill_id: str) -> str:
        s = self.skills.get(skill_id)
        return s.name if s else skill_id

    def goal(self, goal_id: str) -> GoalDef:
        if goal_id not in self.goals:
            raise KnowledgeError(f"unknown goal {goal_id}")
        return self.goals[goal_id]

    def expanded_requirements(self, goal_id: str, implicit_level: float = 0.6,
                              implicit_importance_decay: float = 0.8) -> dict[str, dict]:
        goal = self.goal(goal_id)
        req: dict[str, dict] = {}
        for r in goal.requirements:
            req[r.skill_id] = {"required_level": r.required_level, "importance": r.importance,
                               "implicit": False, "required_by": []}
        frontier = [(r.skill_id, r.importance) for r in goal.requirements]
        while frontier:
            sid, imp = frontier.pop()
            for p in self.prereqs.get(sid, []):
                new_imp = round(imp * implicit_importance_decay, 4)
                if p in req:
                    if req[p]["implicit"]:
                        if sid not in req[p]["required_by"]:
                            req[p]["required_by"].append(sid)
                        if new_imp > req[p]["importance"]:
                            req[p]["importance"] = new_imp
                            frontier.append((p, new_imp))
                    continue
                req[p] = {"required_level": implicit_level, "importance": new_imp,
                          "implicit": True, "required_by": [sid]}
                frontier.append((p, new_imp))
        return req
