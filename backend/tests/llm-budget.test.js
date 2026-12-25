import test from "node:test";
import assert from "node:assert/strict";
import { completionBudget } from "../utils/llm.util.js";

test("short answers keep room for hidden reasoning", () => {
    assert.equal(completionBudget(120, true), 1620);
});

test("the answer budget is unchanged when reasoning is off", () => {
    assert.equal(completionBudget(120, false), 120);
});

test("the budget never passes the Sarvam starter plan limit", () => {
    assert.equal(completionBudget(4096, true), 4096);
});
