import test from "node:test";
import assert from "node:assert/strict";
import { claimsDone } from "../services/buddyAgent.service.js";

test("a reply that claims an unconfirmed change is caught", () => {
    assert.ok(claimsDone("Done — your weekly study time is 6 hours."));
    assert.ok(claimsDone("Your study time is now set to 6 h/week."));
    assert.ok(claimsDone("I've switched your goal to Data Analyst."));
});

test("a reply that asks for confirmation is left alone", () => {
    assert.ok(!claimsDone("I'll set your study time to 6 hours. Confirm?"));
    assert.ok(!claimsDone("Once you are done with exams, we can go back to normal."));
});
