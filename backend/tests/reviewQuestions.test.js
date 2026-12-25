import assert from "node:assert/strict";
import test from "node:test";
import { generateReviewQuestions, reviewSource } from "../services/reviewQuestions.service.js";

const questions = [
    { question: "What does binary search require?", answer: "A sorted sequence." },
    { question: "What happens at each step?", answer: "The remaining range halves." },
    { question: "When should the search stop?", answer: "On a match or an empty range." }
];

test("review questions use a separate Token Factory model and return only bounded Q&A", async () => {
    const result = await generateReviewQuestions({ text: "Binary search halves the range.", language: "en-IN" },
        async (path, options) => {
            assert.equal(path, "/v2/chat/completions");
            const request = JSON.parse(options.body);
            assert.equal(request.model, "gemma4");
            assert.match(request.messages[1].content, /halves the range/);
            return { choices: [{ message: { content: `\`\`\`json\n${JSON.stringify({ questions })}\n\`\`\`` } }] };
        });
    assert.deepEqual(result, questions);
});

test("malformed or repeated generated questions are not shown", async () => {
    await assert.rejects(() => generateReviewQuestions({ text: "Material", language: "en-IN" }, async () => ({
        choices: [{ message: { content: JSON.stringify({ questions: [questions[0], questions[0], questions[0]] }) } }]
    })), { statusCode: 502 });
});

test("review generation cannot load another student's note", async () => {
    await assert.rejects(() => reviewSource("requesting-student", { kind: "note", id: "other-note" }, async (sql, params) => {
        assert.match(sql, /WHERE student_id = \$1 AND id::text = \$2/);
        assert.deepEqual(params, ["requesting-student", "other-note"]);
        return { rows: [] };
    }), { statusCode: 404 });
});
