import assert from "node:assert/strict";
import test from "node:test";
import { assertCodeExerciseOwner, listCodeExerciseProgress, recordCodeExercise } from "../services/codeExercises.service.js";

test("runnable results are owner-scoped practice records and retries preserve the first pass", async () => {
    const passedAt = "2026-12-20T10:00:00.000Z";
    const progress = await recordCodeExercise("student-1", "withdraw", true, async (sql, values) => {
        assert.match(sql, /ON CONFLICT \(student_id, exercise_id\)/);
        assert.match(sql, /COALESCE\(code_exercise_progress.passed_at, EXCLUDED.passed_at\)/);
        assert.deepEqual(values, ["student-1", "withdraw", true]);
        return { rows: [{ exercise_id: "withdraw", attempts: 2, passed_at: passedAt }] };
    });
    assert.deepEqual(progress, { exercise_id: "withdraw", attempts: 2, passed_at: passedAt, tier: "practice" });
});

test("a failed attempt never creates a pass date", async () => {
    const progress = await recordCodeExercise("student-1", "withdraw", false, async (sql, values) => {
        assert.match(sql, /CASE WHEN \$3 THEN now\(\) END/);
        assert.deepEqual(values, ["student-1", "withdraw", false]);
        return { rows: [{ exercise_id: "withdraw", attempts: 1, passed_at: null }] };
    });
    assert.equal(progress.passed_at, null);
});

test("unknown exercises and non-boolean results are rejected before writing", async () => {
    const query = () => assert.fail("invalid results must not query the database");
    for (const id of ["", "../withdraw", "withdraw-unknown"]) {
        await assert.rejects(recordCodeExercise("student-1", id, true, query), { statusCode: 400 });
    }
    await assert.rejects(recordCodeExercise("student-1", "withdraw", "true", query), { statusCode: 400 });
});

test("the completion list excludes failed attempts and belongs to the signed-in student", async () => {
    await listCodeExerciseProgress("student-2", async (sql, values) => {
        assert.match(sql, /WHERE student_id = \$1 AND passed_at IS NOT NULL/);
        assert.deepEqual(values, ["student-2"]);
        return { rows: [] };
    });
});

test("a dashboard cannot read or save progress after the signed-in account changes", () => {
    assert.doesNotThrow(() => assertCodeExerciseOwner("student-1", "student-1"));
    assert.throws(() => assertCodeExerciseOwner("student-1", "student-2"), { statusCode: 409 });
    assert.throws(() => assertCodeExerciseOwner(undefined, "student-2"), { statusCode: 409 });
});
