import assert from "node:assert/strict";
import { test } from "node:test";
import { findLessonTopic, pickTopic } from "../lib/content/lesson-topics.ts";

const differentiation = { topic_id: "CALC_01", title: "Differentiation" };
const integration = { topic_id: "CALC_02", title: "Integration" };
const topics = [differentiation, integration];

test("a task uses its explicit topic ID even when the displayed title differs", () => {
  assert.equal(pickTopic(topics, "CALC_02", "Differentiation"), integration);
  assert.equal(pickTopic(topics, "missing", "Differentiation"), null);
});

test("a saved math task without a topic ID opens only the matching lesson", () => {
  assert.equal(pickTopic(topics, null, " Integration "), integration);
  assert.equal(pickTopic(topics, null, "Integration (continues next session)"), integration);
  assert.equal(pickTopic(topics, null, "Short level check"), null);
  assert.equal(pickTopic(undefined, null, "Integration"), null);
});

test("a cited lesson resolves by ID across skills", () => {
  const catalogue = { programming: [{ topic_id: "MOD_001_01", title: "Abstraction" }], math_calculus: topics };
  assert.equal(findLessonTopic(catalogue, "CALC_01"), differentiation);
  assert.equal(findLessonTopic(catalogue, "missing"), null);
});
