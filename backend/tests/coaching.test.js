import assert from "node:assert/strict";
import test from "node:test";
import * as coach from "../services/coaching.service.js";

test("the two misconception distractors lead to separate explanations and practice", async () => {
    const alias = await coach.explainCoachingChoice(0, "en-IN");
    const inPlace = await coach.explainCoachingChoice(2, "en-IN");
    assert.equal(alias.focus, "M-PY-ALIAS");
    assert.equal(inPlace.focus, "M-PY-INPLACE");
    assert.equal(alias.lesson.topic_id, "MOD_001_05");
    assert.match(alias.text, /same list/);
    assert.match(inPlace.text, /returns `None`/);
    assert.equal((await coach.coachingFollowUp({ choice: 0 })).question.id, "copy-before-edit");
    assert.equal((await coach.coachingFollowUp({ choice: 2 })).question.id, "sort-return-value");
    assert.equal((await coach.coachingFollowUp({ choice: 1 })).question.id, "preserve-original-order");
});

test("coaching reports the actual language, including an English translation fallback", async () => {
    const localize = async (texts, language, { strict }) => {
        assert.equal(strict, true);
        return { texts: texts.map((text) => `${language}: ${text}`), translated: true };
    };
    const tamil = await coach.explainCoachingChoice(0, "ta-IN", localize);
    assert.equal(tamil.language, "ta-IN");
    assert.match(tamil.text, /^ta-IN:/);
    assert.match(tamil.prompt, /^ta-IN:/);
    const english = await coach.explainCoachingChoice(2, "hi-IN", async (texts) => ({ texts, translated: false }));
    assert.equal(english.language, "en-IN");
    assert.match(english.text, /returns `None`/);
});

test("Prism's rubric result changes the follow-up and an outage preserves the default", async () => {
    const input = { choice: 0, language: "ta-IN", answer: "இரண்டு பெயர்கள் ஒரே பட்டியலைக் குறிக்கின்றன." };
    const translate = async (text, source, target) => {
        assert.deepEqual([text, source, target], [input.answer, "ta-IN", "en-IN"]);
        return "Both names refer to the same list.";
    };
    const assess = async ({ answer, points }) => {
        assert.equal(answer, "Both names refer to the same list.");
        assert.match(points[0], /same list/);
        return [];
    };
    const services = { translate, assess, enabled: true, localize: async (texts) => ({ texts, translated: false }) };
    const transfer = await coach.coachingFollowUp(input, services);
    assert.equal(transfer.question.id, "transfer-to-queues");
    assert.equal(transfer.feedback.status, "prism");
    const review = await coach.coachingFollowUp(input, { ...services, assess: async () => [0] });
    assert.equal(review.question.id, "copy-before-edit");
    const outage = await coach.coachingFollowUp(input, { ...services, assess: async () => { throw Error("provider down"); } });
    assert.equal(outage.question.id, "copy-before-edit");
    assert.equal(outage.feedback.status, "unavailable");
});

test("coaching only exposes valid choices and never reveals a practice answer before submission", async () => {
    assert.throws(() => coach.coachingChoice("0"), { statusCode: 400 });
    assert.throws(() => coach.coachingChoice(4), { statusCode: 400 });
    await assert.rejects(coach.coachingFollowUp({ choice: 0, answer: " " }), { statusCode: 400 });
    const { question } = await coach.coachingFollowUp({ choice: 0 });
    assert.equal(Object.hasOwn(question, "answer"), false);
    assert.equal((await coach.gradeCoachingFollowUp(question.id, 0, "en-IN")).correct, true);
    assert.equal((await coach.gradeCoachingFollowUp(question.id, 1, "en-IN")).correct, false);
    await assert.rejects(coach.gradeCoachingFollowUp("Q_PY_D7", 0, "en-IN"), { statusCode: 404 });
});

test("feedback on a correct first answer can still uncover a gap", async () => {
    const input = { choice: 1, answer: "It sorts the list in place." };
    const repair = await coach.coachingFollowUp(input, { enabled: true, assess: async () => [0] });
    const transfer = await coach.coachingFollowUp(input, { enabled: true, assess: async () => [] });
    assert.equal(repair.question.id, "preserve-original-order");
    assert.equal(transfer.question.id, "transfer-to-queues");
});
