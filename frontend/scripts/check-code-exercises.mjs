import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CHECK_PREAMBLE, CHECK_SUMMARY, CODE_EXERCISES } from "../lib/content/code-exercises.ts";
import { solutions } from "./code-exercise-solutions.mjs";

const run = (source) => execFileSync("uv", ["run", "--no-project", "python", "-c", source], {
  encoding: "utf8",
  timeout: 10000,
});

test("runnable practice ids match the API catalogue and lesson links exist", () => {
  const ids = CODE_EXERCISES.map(({ id }) => id).sort();
  const files = JSON.parse(readFileSync(new URL("../../seed_data/lessons.json", import.meta.url), "utf8"));
  const topicIds = new Set(Object.values(files.topics).flat().map(({ topic_id }) => topic_id));
  const service = readFileSync(new URL("../../backend/services/codeExercises.service.js", import.meta.url), "utf8");
  const apiIds = [...service.match(/exerciseIds = new Set\(\[([\s\S]*?)\]/)[1].matchAll(/"([^"]+)"/g)]
    .map((match) => match[1]).sort();
  assert.deepEqual(ids, apiIds);
  assert.deepEqual(ids, Object.keys(solutions).sort());
  assert.equal(new Set(ids).size, ids.length);
  for (const exercise of CODE_EXERCISES) assert.ok(topicIds.has(exercise.topic_id), exercise.id);
});

for (const { id, starter, tests } of CODE_EXERCISES) {
  test(`${id}: starter fails and reference solution passes`, () => {
    const checks = `\n${CHECK_PREAMBLE}\n${tests}\n${CHECK_SUMMARY}`;
    assert.match(run(starter + checks), /^NOT YET - /m);
    const output = run(solutions[id] + checks);
    assert.match(output, /^ALL PASS$/m);
    assert.doesNotMatch(output, /^FAIL /m);
  });
}
