import { randomUUID } from "node:crypto";
import pool from "../config/db.js";
import { sarvamRequest } from "../utils/sarvamRequest.js";
import { skillName } from "./content.service.js";
import { engine } from "./student.service.js";

const ROOT = "https://chat.sarvamclaw.sarvam.ai";
const headers = { "X-Panja-Origin": "managed_agents", "Content-Type": "application/json" };
const unavailable = () => Object.assign(new Error("A complete weekly review was not available. Your plan is unchanged."), { statusCode: 502 });
const bounded = (value, max) => typeof value === "string" && !!value.trim() && value.trim().length <= max;

export function weeklyReviewAgent() {
    const id = process.env.SARVAM_WEEKLY_REVIEW_AGENT_ID?.trim();
    return process.env.SARVAM_WEEKLY_REVIEW_ENABLED === "1" && process.env.SARVAM_API_KEY?.trim() && id ? id : null;
}

export async function weeklyReviewContext(studentId) {
    const [version, { rows }] = await Promise.all([
        engine(`/plans/${encodeURIComponent(studentId)}`),
        pool.query(
            `SELECT event->>'skill_id' AS skill, count(*)::int AS attempts,
                    count(*) FILTER (WHERE event->>'correct' = 'true')::int AS correct
             FROM student_events WHERE student_id = $1 AND source IN ('exercise', 'mock_test')
               AND created_at >= now() - interval '7 days'
             GROUP BY event->>'skill_id' ORDER BY attempts DESC, skill LIMIT 8`, [studentId]
        )
    ]);
    const plan = version.plan;
    return {
        goal: plan.goal_name || plan.goal_id,
        planned_hours_per_week: plan.hours_per_week,
        next: plan.path.filter((step) => step.status === "now" || step.status === "next")
            .slice(0, 3).map((step) => skillName(step.skill_id)),
        last_seven_days: rows.map(({ skill, attempts, correct }) => ({ skill: skillName(skill), attempts, correct }))
    };
}

async function readDraft(response) {
    if (!response.body) throw unavailable();
    const decoder = new TextDecoder();
    let stream = "";
    for await (const chunk of response.body) {
        stream += decoder.decode(chunk, { stream: true });
        if (stream.length > 65000) throw unavailable();
    }
    stream += decoder.decode();
    let text = "";
    let finished = false;
    for (const line of stream.split(/\r?\n/)) {
        if (!line.startsWith("data:") || line.slice(5).trim() === "[DONE]") continue;
        const event = JSON.parse(line.slice(5));
        if (["error", "data-output-error", "data-turn-limit"].includes(event.type)) throw unavailable();
        if (event.type === "text-delta" && typeof event.delta === "string") text += event.delta;
        if (event.type === "finish" && event.finishReason === "stop") finished = true;
    }
    if (!finished) throw unavailable();
    const draft = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""));
    if (!/^(You|Your)\b/.test(String(draft?.summary).trim()) || !bounded(draft?.summary, 400) || !Array.isArray(draft.next_steps) || draft.next_steps.length !== 3 ||
        !draft.next_steps.every((step) => bounded(step, 250))) throw unavailable();
    return { summary: draft.summary.trim(), next_steps: draft.next_steps.map((step) => step.trim()) };
}

export async function draftWeeklyReview(agentId, context, call = sarvamRequest) {
    try {
        return await requestDraft(agentId, context, call);
    } catch {
        return await requestDraft(agentId, context, call);
    }
}

async function requestDraft(agentId, context, call) {
    const options = { baseUrl: ROOT, bearer: true };
    const { id } = await call("/v1/conversations", {
        method: "POST", headers, body: JSON.stringify({ agentId, endUserId: `learner-${randomUUID()}` })
    }, options);
    if (typeof id !== "string" || !id) throw unavailable();
    try {
        const response = await call("/v1/responses", {
            method: "POST", headers,
            body: JSON.stringify({
                id, agentId,
                message: {
                    id: randomUUID(), role: "user",
                    parts: [{ type: "text",
                        text: `Draft a study review using only this data. Respond with JSON: {"summary":"short review","next_steps":["step 1","step 2","step 3"]}. Start the summary with "You" or "Your" and use no names. planned_hours_per_week is a target, not time spent. Do not alter the plan, invoke tools or claim work was done.\n${JSON.stringify(context)}` }]
                }
            })
        }, { ...options, rawResponse: true, timeout: 45000 });
        return await readDraft(response);
    } catch {
        throw unavailable();
    } finally {
        await call(`/v1/conversations/${encodeURIComponent(id)}`, { method: "DELETE", headers },
            { ...options, rawResponse: true, timeout: 5000 }).catch(() => {});
    }
}
