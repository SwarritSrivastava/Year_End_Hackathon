import test from "node:test";
import assert from "node:assert/strict";
import { checkAction, todayIST } from "../services/buddyAgent.service.js";
import { closeJson, mentionsOtherDate, mentionsOtherHours, upcomingDays, withNamedDays, withoutBlockTags } from "../utils/buddyReply.util.js";

const ctx = { row: { profile: { goal_id: "data_analyst", constraints: { hours_per_week: 6 } }, extras: {} } };
const later = (n) => new Date(Date.parse(`${todayIST()}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

test("internal labels are removed and code is kept", () => {
    assert.equal(withoutBlockTags('The app has a lesson: <lessons>"Complexity analysis"</lessons>. Try it.'), 'The app has a lesson: "Complexity analysis". Try it.');
    assert.equal(withoutBlockTags('<plan version="3">Next: SQL</plan>'), "Next: SQL");
    assert.equal(withoutBlockTags("Use `<plan>` or a < b and `x  y`."), "Use `<plan>` or a < b and `x  y`.");
    assert.equal(withoutBlockTags("- one\n    - two  three"), "- one\n    - two three");
});

test("a reply cut off after its action is recovered", () => {
    const cut = '{"reply": "Get well soon {soon}.", "action": {"type": "life_event", "days": 3, "note": "Sick"\n  \n  \n';
    assert.deepEqual(closeJson(cut), { reply: "Get well soon {soon}.", action: { type: "life_event", days: 3, note: "Sick" } });
    assert.equal(closeJson('{"reply": "Half a sent'), null);
    assert.equal(closeJson('{"reply":'), null);
    assert.equal(closeJson("no json"), null);
});

test("the calendar names the weekday of each date", () => {
    const days = upcomingDays("2026-12-27", 6).split("\n");
    assert.equal(days[0], "Sunday 2026-12-27 (today)");
    assert.equal(days[5], "Friday 2027-01-01");
});

test("a date outside the proposed days is noticed", () => {
    assert.ok(mentionsOtherDate("Exams until Friday (28 Dec).", "2026-12-30", 3));
    assert.ok(mentionsOtherDate("From 2026-12-27 to 2027-01-04.", "2026-12-27", 6));
    assert.ok(!mentionsOtherDate("From 27 Dec to January 1st. You may rest.", "2026-12-27", 6));
    assert.ok(!mentionsOtherDate("Your plan gets lighter until Friday.", "2026-12-27", 6));
});

test("a lighter period ends on the named day", async () => {
    const { proposal } = await checkAction({ type: "life_event", kind: "exams", start: todayIST(), until: later(5), days: null, hours: null }, ctx);
    assert.equal(proposal.days, 6);
    const again = await checkAction(proposal, ctx);
    assert.equal(again.proposal.days, 6);
});

test("a lighter period can use a number of days", async () => {
    const byDays = await checkAction({ type: "life_event", kind: "sick", start: todayIST(), until: null, days: 3, hours: null }, ctx);
    assert.equal(byDays.proposal.days, 3);
    const badDate = await checkAction({ type: "life_event", kind: "sick", start: todayIST(), until: later(-2), days: 2, hours: null }, ctx);
    assert.equal(badDate.proposal.days, 2);
    const long = await checkAction({ type: "life_event", kind: "busy", start: todayIST(), until: later(90), days: null, hours: null }, ctx);
    assert.equal(long.proposal.days, 30);
});

test("weekdays the student names decide the dates", () => {
    const today = "2026-12-27";
    const event = { type: "life_event", kind: "travel", start: today, until: "2027-01-03", days: 5 };
    const dates = (message, action = event) => { const { start, until, days } = withNamedDays(action, message, today); return [start, until, days]; };
    assert.deepEqual(dates("I'm travelling from Tuesday to Saturday"), ["2026-12-29", "2027-01-02", null]);
    assert.deepEqual(dates("Exams until Friday, move my tasks"), [today, "2027-01-01", null]);
    assert.deepEqual(dates("Busy until Sunday"), [today, "2027-01-03", null]);
    assert.deepEqual(dates("I'm away between Monday and Wednesday"), ["2026-12-28", "2026-12-30", null]);
    assert.deepEqual(dates("I'm sick for 5 days"), [today, "2027-01-03", 5]);
    assert.deepEqual(dates("I have exams until next Friday"), [today, "2027-01-03", 5]);
    const tomorrow = { ...event, start: "2026-12-28" };
    assert.deepEqual(dates("I have exams until Friday", tomorrow), [today, "2027-01-01", null]);
    assert.deepEqual(dates("Exams start tomorrow, until Friday", tomorrow), ["2026-12-28", "2027-01-01", null]);
    const other = { type: "set_hours", hours: 3 };
    assert.equal(withNamedDays(other, "3 hours until Friday", today), other);
    assert.equal(withNamedDays(null, "until Friday", today), null);
});

test("a wrong number of days in the reply is noticed", () => {
    assert.ok(mentionsOtherDate("I can lower your study time for the next 5 days.", "2026-12-27", 6));
    assert.ok(!mentionsOtherDate("I can lower your study time for the next 3 days.", "2026-12-27", 3));
});

test("study hours that differ from the proposal are noticed", () => {
    assert.ok(mentionsOtherHours("I suggest 2 hours a day.", [0.5, 6]));
    assert.ok(mentionsOtherHours("I suggest two hours.", [0.5, 6]));
    assert.ok(mentionsOtherHours("That is 6 h per day.", [0.5, 6]));
    assert.ok(!mentionsOtherHours("Your 6 h/week drops to 0.5 h/week.", [0.5, 6]));
    assert.ok(!mentionsOtherHours("Rest well and confirm below.", [0.5, 6]));
});
