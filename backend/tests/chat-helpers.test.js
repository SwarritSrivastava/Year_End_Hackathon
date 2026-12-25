import test from "node:test";
import assert from "node:assert/strict";
import {
    trimHistory, matchResources, buildSources
} from "../utils/retrieval.util.js";
import { evaluateCase, summarise } from "../utils/buddyEval.util.js";

const msg = (role, content) => ({ role, content });

test("trimHistory keeps everything when it is short", () => {
    const h = [msg("user", "a"), msg("assistant", "b"), msg("user", "c")];
    assert.deepEqual(trimHistory(h), h);
});

test("trimHistory keeps the newest messages and starts on a student message", () => {
    const h = Array.from({ length: 10 }, (_, i) => msg(i % 2 ? "assistant" : "user", `m${i}`));
    const out = trimHistory(h, { maxMessages: 5 });
    assert.equal(out[0].role, "user");
    assert.equal(out.at(-1).content, "m9");
    assert.ok(out.length <= 5);
});

test("trimHistory respects the character budget but always keeps the latest message", () => {
    const h = [msg("user", "x".repeat(50)), msg("assistant", "y".repeat(50)), msg("user", "z".repeat(50))];
    const out = trimHistory(h, { maxChars: 60 });
    assert.equal(out.at(-1).content, "z".repeat(50));
    assert.equal(out.length, 1);
});

const RES = [
    { resource_id: "kaggle_python", title: "Kaggle Learn: Python", provider: "Kaggle", url: "https://x", skills: { programming: 1 }, how_to_use: "Do every exercise", hours: 5, level: "beginner" },
    { resource_id: "pro_git", title: "Pro Git (free book)", provider: "Git", url: "https://y", skills: { tools: 1 }, how_to_use: "Read", hours: 8, level: "beginner" }
];

test("matchResources finds the resource by title words, best first", () => {
    const out = matchResources("I want to learn Python from scratch", RES);
    assert.equal(out[0].resource_id, "kaggle_python");
    assert.equal(out.length, 1);
});

test("matchResources returns nothing for filler or unrelated questions", () => {
    assert.deepEqual(matchResources("what about this lesson please", RES), []);
    assert.deepEqual(matchResources("explain thermodynamics", RES), []);
});

test("buildSources lists lessons then resources with ids a UI can show", () => {
    const out = buildSources([{ topic_id: "MOD_013_02", skill_id: "databases_systems", skill_name: "Databases", title: "SQL", minutes: 30 }],
        [{ resource_id: "kaggle_python", title: "Kaggle Learn: Python", provider: "Kaggle", hours: 5, url: "https://x" }]);
    assert.deepEqual(out.map((s) => [s.type, s.id]), [["lesson", "MOD_013_02"], ["resource", "kaggle_python"]]);
    assert.equal(out[0].detail, "Databases, 30 min");
    assert.equal(out[1].url, "https://x");
});

test("evaluateCase: sources, matches and missing information", () => {
    const sources = [{ id: "MOD_013_02" }];
    assert.equal(evaluateCase({ expect: { sourcesInclude: ["mod_013_02"], replyMatches: ["\\bjoin\\b"] } }, { reply: "A join links tables.", sources }).pass, true);
    assert.equal(evaluateCase({ expect: { sourcesInclude: ["OPT_01"] } }, { reply: "x", sources }).pass, false);
    assert.equal(evaluateCase({ expect: { sourcesExclude: ["MOD_013_02"] } }, { reply: "x", sources }).pass, false);
    assert.equal(evaluateCase({ expect: { missingInfo: true } }, { reply: "The app has no lesson on this." }).pass, true);
    assert.equal(evaluateCase({ expect: { missingInfo: true } }, { reply: "Kubernetes runs containers." }).pass, false);
});

test("summarise groups results by check", () => {
    const out = summarise([{ check: "a", pass: true }, { check: "a", pass: false }, { check: "b", pass: true }]);
    assert.deepEqual(out, [{ check: "a", total: 2, passed: 1 }, { check: "b", total: 1, passed: 1 }]);
});

test("the question set is well formed", async () => {
    const { default: fs } = await import("node:fs");
    const { cases } = JSON.parse(fs.readFileSync(new URL("../eval/buddy_questions.json", import.meta.url), "utf8"));
    const ids = cases.map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length, "case ids are unique");
    const checks = new Set(cases.map((c) => c.check));
    for (const c of ["retrieval", "grounding", "sources", "missing_info", "context", "followup", "return_to_plan"]) assert.ok(checks.has(c), c);
    for (const c of cases) assert.ok(c.turns.length >= 1 && c.turns.every((t) => t.say));
});
