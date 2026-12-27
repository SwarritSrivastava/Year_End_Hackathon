import assert from "node:assert/strict";
import { test } from "node:test";
import { practiceTranslationText } from "../lib/content/practice-translation.ts";

test("the translation contains only visible prose and preserves answer choice order", () => {
  assert.equal(practiceTranslationText({
    format: "two_tier",
    stem: "What is the result?",
    options: ["First", "Second"],
    reason_options: ["Reason one", "Reason two"],
    code: "untouched()",
    answer: "private key",
    explanation: "private explanation",
    hint: "private hint",
  }), "What is the result?\n\nA. First\nB. Second\n\nReasons:\n1. Reason one\n2. Reason two");
});

test("typed questions and incomplete or oversized translations are omitted", () => {
  assert.equal(practiceTranslationText({ format: "ordering", stem: "Sequence", options: ["one", "two"] }), "");
  assert.equal(practiceTranslationText({ format: "mcq", stem: "No options", options: [] }), "");
  assert.equal(practiceTranslationText({ format: "mcq", stem: "x".repeat(4000), options: ["one"] }), "");
});
