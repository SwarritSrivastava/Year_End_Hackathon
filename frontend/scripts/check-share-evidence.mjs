import assert from "node:assert/strict";
import { test } from "node:test";
import { masteryEvidenceLines } from "../lib/content/share-evidence.ts";

const programming = { skill_id: "programming", evidence_strength: "strong" };

test("the shared mastery line uses the actual mastery date and evidence", () => {
  const lines = masteryEvidenceLines([programming], [{
    skill_id: "programming",
    name: "Programming",
    mastered: { at: "2026-12-20T23:00:00Z", evidence: { mastery: 8 } },
  }]);
  assert.deepEqual(lines, ["- Programming — 20 Dec 2026 · strong evidence · 8 mastery-check answers"]);
});

test("goal-level estimates and checks outside the current goal do not appear as mastered", () => {
  assert.deepEqual(masteryEvidenceLines([programming], [
    { skill_id: "programming", name: "Programming", mastered: null },
    { skill_id: "dsa", name: "Algorithms", mastered: { at: null, evidence: { mastery: 6 } } },
  ]), []);
});

test("older mastery records without a date remain shareable without inventing one", () => {
  assert.deepEqual(masteryEvidenceLines([programming], [{
    skill_id: "programming", name: "Programming", mastered: { at: null, evidence: { mastery: 6 } },
  }]), ["- Programming — date unavailable · strong evidence · 6 mastery-check answers"]);
});
