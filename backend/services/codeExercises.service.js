import pool from "../config/db.js";

const exerciseIds = new Set([
    "withdraw", "distinction", "stack-peek", "factorial", "count-words", "queue-dequeue",
    "summarise-sales", "clean-scores", "train-test-split", "accuracy-at-threshold",
    "euler-step", "binary-search", "capstone-dev-1", "capstone-dev-2", "capstone-dev-3", "capstone-dev-4"
]);
const queryPool = (...args) => pool.query(...args);
const invalid = (message) => Object.assign(new Error(message), { statusCode: 400 });

export function assertCodeExerciseOwner(expectedStudent, authenticatedStudent) {
    if (expectedStudent !== String(authenticatedStudent)) {
        throw Object.assign(new Error("Your signed-in account changed. Reload Manabi before saving or viewing coding progress."),
            { statusCode: 409 });
    }
}

export async function recordCodeExercise(studentId, exerciseId, passed, query = queryPool) {
    if (!exerciseIds.has(exerciseId)) throw invalid("Unknown exercise.");
    if (typeof passed !== "boolean") throw invalid("The exercise result must be true or false.");
    const { rows: [record] } = await query(
        `INSERT INTO code_exercise_progress (student_id, exercise_id, attempts, passed_at)
         VALUES ($1, $2, 1, CASE WHEN $3 THEN now() END)
         ON CONFLICT (student_id, exercise_id) DO UPDATE
         SET attempts = code_exercise_progress.attempts + 1,
             passed_at = COALESCE(code_exercise_progress.passed_at, EXCLUDED.passed_at)
         RETURNING exercise_id, attempts, passed_at`,
        [studentId, exerciseId, passed]
    );
    return { ...record, tier: "practice" };
}

export async function listCodeExerciseProgress(studentId, query = queryPool) {
    const { rows } = await query(
        `SELECT exercise_id, attempts, passed_at FROM code_exercise_progress
         WHERE student_id = $1 AND passed_at IS NOT NULL ORDER BY passed_at, exercise_id`,
        [studentId]
    );
    return rows;
}
