import test from "node:test";
import assert from "node:assert/strict";
import { demoStudents, findGoal, goals, goalSkills, isSkill, lessons, questions, resources } from "../services/content.service.js";
import { matchGoals } from "../utils/goalMatch.js";

test("goals, lessons, questions and resources only use known skills", () => {
    for (const g of goals) for (const r of g.requirements) assert.ok(isSkill(r.skill_id), `${g.goal_id} ${r.skill_id}`);
    for (const l of lessons) assert.ok(isSkill(l.skill_id), l.topic_id);
    for (const q of questions) assert.ok(isSkill(q.skill_id), q.item_id);
    for (const r of resources) assert.ok(Object.keys(r.skills).every(isSkill), r.resource_id);
    for (const p of demoStudents) assert.ok(findGoal(p.profile.goal_id), p.persona_id);
});

test("every goal skill has questions for each stage", () => {
    for (const g of goals) for (const s of goalSkills(g.goal_id)) {
        for (const pool of ["diagnostic", "practice", "mastery"]) {
            assert.ok(questions.some((q) => q.skill_id === s.skill_id && q.pool === pool), `${s.skill_id} ${pool}`);
        }
    }
});

test("every goal skill has an in-app lesson", () => {
    const lessonSkills = new Set(lessons.map((lesson) => lesson.skill_id));
    for (const goal of goals) {
        for (const { skill_id } of goalSkills(goal.goal_id)) {
            assert.ok(lessonSkills.has(skill_id), `${goal.goal_id}: missing a lesson for ${skill_id}`);
        }
    }
});

test("goals are matched without the chat model", () => {
    assert.equal(matchGoals("I want to become a data scientist", goals), "data_scientist");
    assert.equal(matchGoals("backend developer job", goals), "software_developer");
    assert.equal(matchGoals("I want to be a business analyst", goals), "data_analyst");
    assert.equal(matchGoals("I am not sure yet", goals), "unsure");
    assert.equal(matchGoals("I want to be a chef", goals), "unsupported");
});
