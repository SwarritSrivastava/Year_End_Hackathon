import assert from "node:assert/strict";
import test from "node:test";
import { questions } from "../services/content.service.js";
import { practiceFeedback, practiceFeedbackInput } from "../services/prismFeedback.service.js";

const practice = questions.find((q) => q.pool === "practice" && q.format === "short_answer");
const mastery = questions.find((q) => q.pool === "mastery" && q.format === "short_answer");

test("Prism reports a rubric point to revisit from the student's saved practice answer", async () => {
    const attempt = await practiceFeedbackInput("student", practice.question_id, "student-exercise-q1-123",
        async (sql, params) => {
            assert.match(sql, /event->>'event_id' = \$3/);
            assert.deepEqual(params, ["student", practice.question_id, "student-exercise-q1-123"]);
            return { rows: [{ source: "exercise", response: "I explained part of this idea." }] };
        });
    const result = await practiceFeedback(attempt, async (path, options) => {
        assert.equal(path, "/v2/systemone");
        const input = JSON.parse(options.body);
        assert.equal(input.model, "sarvam-prism");
        assert.equal(input.state.answer, "I explained part of this idea.");
        const answers = Object.fromEntries(Object.keys(input.questions).map((id) => [id, { type: "noul", noul: 0.9 }]));
        answers.rubric_0.noul = 0.1;
        return { answers };
    });
    assert.deepEqual(result, { revisit: [practice.rubric.points[0].text] });
});

test("assessment questions are rejected before any grading or provider call", async () => {
    const unexpected = async () => assert.fail("an assessment reached the database");
    await assert.rejects(() => practiceFeedbackInput("student", mastery.question_id, "x", unexpected), { statusCode: 404 });
    await assert.rejects(() => practiceFeedbackInput("student", practice.question_id, "x",
        async () => ({ rows: [] })), { statusCode: 409 });
    await assert.rejects(() => practiceFeedbackInput("student", practice.question_id, "x",
        async () => ({ rows: [{ source: "mock_test", response: "A scheduled test answer." }] })), { statusCode: 409 });
});
