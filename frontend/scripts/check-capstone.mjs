import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { expenseTracker, completedCapstoneStages } from "../lib/content/capstone.ts";
import { CODE_EXERCISES, codeExerciseFor } from "../lib/content/code-exercises.ts";
import { solutions } from "./code-exercise-solutions.mjs";

test("capstone completion advances in order despite unrelated saved exercises", () => {
  const [first, second, third, fourth] = expenseTracker.stages;
  assert.equal(completedCapstoneStages(["withdraw", first, third, fourth]), 1);
  assert.equal(completedCapstoneStages([fourth, third, second, first]), 4);
});

test("all stages use the same editable starter without replacing existing lesson exercises", () => {
  const stages = expenseTracker.stages.map((id) => CODE_EXERCISES.find((exercise) => exercise.id === id));
  assert.equal(new Set(stages.map((stage) => stage.starter)).size, 1);
  assert.equal(codeExerciseFor("MOD_001_01").id, "withdraw");
  assert.equal(codeExerciseFor("MOD_001_03"), undefined);
});

test("the downloaded capstone reference runs as a standalone project", () => {
  const final = expenseTracker.stages.at(-1);
  const out = execFileSync("uv", ["run", "--no-project", "python", "-c", solutions[final] + expenseTracker.demo], {
    encoding: "utf8",
    timeout: 10000,
  });
  assert.equal(out.trim(), "Total: 200\nTop category: food (150)\nTransactions: 3");
});
