import pool from "../config/db.js";
import { MAX_TEXT } from "../utils/answerGrading.js";
import { sarvamRequest } from "../utils/sarvamRequest.js";
import { findQuestion } from "./content.service.js";

const invalid = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const queryPool = (...args) => pool.query(...args);

export const prismEnabled = () =>
    process.env.SARVAM_PRISM_ENABLED === "1" && Boolean(process.env.SARVAM_API_KEY?.trim());

export async function practiceFeedbackInput(studentId, questionId, attemptId, query = queryPool) {
    const question = findQuestion(questionId);
    if (question.pool !== "practice" || question.format !== "short_answer") {
        throw invalid("Feedback is only available for short-answer practice.", 404);
    }
    if (typeof attemptId !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(attemptId)) {
        throw invalid("Submit this answer again, then ask for feedback.", 400);
    }
    const { rows: [submitted] } = await query(
        `SELECT source, event->'engine'->>'response' AS response FROM student_events
         WHERE student_id = $1 AND event->>'question_id' = $2 AND event->>'event_id' = $3 ORDER BY id DESC LIMIT 1`,
        [studentId, questionId, attemptId]
    );
    if (submitted?.source !== "exercise" || !submitted.response?.trim()) {
        throw invalid("Submit a written practice answer before asking for feedback.", 409);
    }
    return { question, answer: submitted.response.slice(0, MAX_TEXT) };
}

export async function rubricRevisit({ stem, points, answer }, call = sarvamRequest) {
    const result = await call("/v2/systemone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            model: "sarvam-prism",
            state: { question: stem, answer },
            questions: Object.fromEntries(points.map((point, index) => [
                `rubric_${index}`, { type: "noul", instructions: `Does the learner's answer correctly explain this point? ${point}` }
            ]))
        })
    });
    const probabilities = points.map((_point, index) => result?.answers?.[`rubric_${index}`]?.noul);
    if (!probabilities.every((p) => Number.isFinite(p) && p >= 0 && p <= 1)) {
        throw invalid("Extra feedback was unavailable. Your regular feedback is still here.", 502);
    }
    return probabilities.flatMap((probability, index) => probability < 0.35 ? [index] : []);
}

export async function practiceFeedback({ question, answer }, call = sarvamRequest) {
    const points = question.rubric.points.map((point) => point.text);
    const indexes = await rubricRevisit({ stem: question.stem, points, answer }, call);
    return { revisit: indexes.map((index) => points[index]) };
}
