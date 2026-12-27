import assert from "node:assert/strict";
import test from "node:test";
import { draftWeeklyReview } from "../services/weeklyReview.service.js";

const draft = { summary: "You practised list references.", next_steps: ["Explain aliasing.", "Copy a list.", "Retry the exercise."] };

test("weekly review returns only a validated read-only draft and closes its session", async () => {
    const paths = [];
    const result = await draftWeeklyReview("study-agent", { goal: "Programming", hours: 4 }, async (path, options) => {
        paths.push(`${options.method} ${path}`);
        assert.equal(new Headers(options.headers).get("X-Panja-Origin"), "managed_agents");
        if (path === "/v1/conversations") {
            assert.match(JSON.parse(options.body).endUserId, /^learner-[0-9a-f-]{36}$/);
            return { id: "session-1" };
        }
        if (options.method === "DELETE") return new Response(null, { status: 204 });
        const body = JSON.parse(options.body);
        assert.equal(body.agentId, "study-agent");
        assert.match(body.message.parts[0].text, /"goal":"Programming"/);
        return new Response(`data: ${JSON.stringify({ type: "text-delta", delta: JSON.stringify(draft) })}\n\ndata: {"type":"finish","finishReason":"stop"}\n\ndata: [DONE]\n\n`);
    });
    assert.deepEqual(result, draft);
    assert.deepEqual(paths, ["POST /v1/conversations", "POST /v1/responses", "DELETE /v1/conversations/session-1"]);
});

test("a truncated weekly review is rejected and its session is still closed", async () => {
    let closed = false;
    await assert.rejects(() => draftWeeklyReview("study-agent", {}, async (path, options) => {
        if (path === "/v1/conversations") return { id: "session-1" };
        if (options.method === "DELETE") { closed = true; return new Response(null, { status: 204 }); }
        return new Response(`data: ${JSON.stringify({ type: "text-delta", delta: JSON.stringify(draft) })}\n\n`);
    }), { statusCode: 502 });
    assert.equal(closed, true);
});

test("a weekly review that names someone is drafted again", async () => {
    let tries = 0;
    const call = async (path, options) => {
        if (path === "/v1/conversations") return { id: "session-1" };
        if (options.method === "DELETE") return new Response(null, { status: 204 });
        tries += 1;
        const text = JSON.stringify(tries === 1 ? { ...draft, summary: "Asha practised list references." } : draft);
        return new Response(`data: ${JSON.stringify({ type: "text-delta", delta: text })}\n\ndata: {"type":"finish","finishReason":"stop"}\n\n`);
    };
    assert.deepEqual(await draftWeeklyReview("study-agent", {}, call), draft);
    assert.equal(tries, 2);
});
