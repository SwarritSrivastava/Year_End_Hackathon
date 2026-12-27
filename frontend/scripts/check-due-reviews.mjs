import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeDueReviews } from "../lib/content/due-reviews.ts";

const tasks = [
  { key: "lesson", t: { type: "new", minutes: 30 } },
  { key: "first-revision", t: { type: "revision", minutes: 5 } },
  { key: "second-revision", t: { type: "revision", minutes: 12 } },
  { key: "third-revision", t: { type: "revision", minutes: 8 } },
];

test("the review summary counts only unfinished revisions and points to the first one", () => {
  assert.deepEqual(summarizeDueReviews(tasks, new Set(["first-revision"])), {
    firstKey: "second-revision",
    count: 2,
    minutes: 20,
  });
});

test("there is no review summary after the last revision is completed", () => {
  assert.equal(summarizeDueReviews(tasks, new Set([
    "first-revision", "second-revision", "third-revision",
  ])), null);
  assert.equal(summarizeDueReviews([], new Set()), null);
});
