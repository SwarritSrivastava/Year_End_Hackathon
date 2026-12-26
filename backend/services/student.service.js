import { randomUUID } from "node:crypto";
import pool from "../config/db.js";
import { demoStudents, findGoal } from "./content.service.js";

const ENGINE_URL = (process.env.SIE_URL || "http://sie:8001").replace(/\/+$/, "");
const fail = (message, statusCode = 400, extra = {}) => Object.assign(new Error(message), { statusCode, ...extra });

export const engine = async (route, { method = "GET", body, timeoutMs = 30000 } = {}) => {
    let res;
    try {
        res = await fetch(`${ENGINE_URL}${route}`, {
            method,
            headers: body ? { "Content-Type": "application/json" } : undefined,
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(timeoutMs)
        });
    } catch (error) {
        console.error(`skill engine ${method} ${route} failed: ${error.message}`);
        throw fail("The skill engine is not reachable right now. Try again in a minute.", 503);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
        const message = typeof data?.detail === "string" ? data.detail : `The skill engine returned ${res.status}`;
        throw fail(message, res.status >= 500 ? 502 : res.status);
    }
    return data;
};

const PROFILE_KEYS = ["goal_id", "self_declared_skills", "diagnostic_scores", "constraints", "preferences"];

export const cleanProfile = (studentId, profile) => ({
    student_id: studentId,
    ...Object.fromEntries(PROFILE_KEYS.filter((k) => profile[k] !== undefined).map((k) => [k, profile[k]]))
});

const queryPool = (...args) => pool.query(...args);

export async function createDemoStudent(personaId, query = queryPool) {
    const persona = demoStudents.find((student) => student.persona_id === personaId);
    if (!persona) throw fail("That sample student no longer exists.", 404);
    const id = randomUUID();
    const { rows: [student] } = await query(
        `WITH account AS (
            INSERT INTO students (id, full_name, email, password_hash, demo_expires_at)
            VALUES ($1::uuid, $2, $1::uuid::text || '@sample.manabi.local', '', now() + interval '12 hours')
            RETURNING id, full_name, email, role, token_version
         ), profile AS (
            INSERT INTO student_profiles (student_id, profile, extras)
            SELECT id, $3::jsonb, $4::jsonb FROM account
         )
         SELECT * FROM account`, [id, persona.name, JSON.stringify(cleanProfile(id, persona.profile)),
            JSON.stringify({ name: persona.name, goal_text: persona.goal_text, plan_start: new Date().toISOString().slice(0, 10) })]);
    return student;
}

export async function cleanExpiredDemoStudents(query = queryPool, callEngine = engine) {
    const { rows } = await query(
        `SELECT id FROM students WHERE demo_expires_at < now() - interval '1 hour'
         AND role = 'student' ORDER BY demo_expires_at LIMIT 100`);
    const results = await Promise.allSettled(rows.map(async ({ id }) => {
        await callEngine(`/plans/${id}`, { method: "DELETE", timeoutMs: 5000 });
        await query(
            `DELETE FROM students WHERE id = $1 AND demo_expires_at < now() - interval '1 hour' AND role = 'student'`, [id]);
    }));
    return results.filter(({ status }) => status === "rejected").length;
}

export const getProfileRow = async (studentId) =>
    (await pool.query("SELECT * FROM student_profiles WHERE student_id = $1", [studentId])).rows[0] || null;

export const requireProfile = async (studentId) => {
    const row = await getProfileRow(studentId);
    if (!row) throw fail("Finish setting up your profile first.", 409);
    return row;
};

export const saveProfile = async (studentId, profile, extras = {}) => {
    await pool.query(
        `INSERT INTO student_profiles (student_id, profile, extras) VALUES ($1, $2, $3)
         ON CONFLICT (student_id) DO UPDATE SET profile = EXCLUDED.profile,
             extras = student_profiles.extras || EXCLUDED.extras, updated_at = now()`,
        [studentId, JSON.stringify(cleanProfile(studentId, profile)), JSON.stringify(extras)]);
};

export const addEvents = async (studentId, events, { source, sessionId = null, applied = false }) => {
    for (const e of events) {
        await pool.query("INSERT INTO student_events (student_id, event, source, session_id, applied) VALUES ($1, $2, $3, $4, $5)",
            [studentId, JSON.stringify(e), source, sessionId, applied]);
    }
};

export const toEvent = (studentId, q, correct, { source, timeSpent, sessionId, misconception = null }) => ({
    event_id: `${studentId}-${sessionId || source}-${q.question_id}-${Date.now()}`,
    student_id: studentId, question_id: q.question_id, skill_id: q.skill_id, topic_id: q.topic_id,
    correct, difficulty: q.difficulty, source, ...(misconception ? { misconception_tag: misconception } : {}),
    format: q.format, time_spent_sec: Number.isFinite(timeSpent) ? Math.max(0, timeSpent) : undefined,
    expected_time_sec: q.expected_time_sec, timestamp: new Date().toISOString()
});

export const syncStudent = async (studentId, trigger = "generate") => {
    const row = await requireProfile(studentId);
    await pool.query("UPDATE student_events SET applied = true WHERE student_id = $1 AND NOT applied", [studentId]);
    const { rows } = await pool.query("SELECT event FROM student_events WHERE student_id = $1 ORDER BY created_at, id", [studentId]);
    const before = await engine(`/plans/${studentId}`).catch(() => null);
    const version = await engine("/plans/generate", { method: "POST",
        body: { profile: cleanProfile(studentId, row.profile), assessment_events: rows.map((r) => r.event), trigger } });
    return { before: before && { version: before.version, readiness: before.plan.readiness }, version };
};

const firstPlans = new Map();

const firstPlan = (studentId) => {
    if (!firstPlans.has(studentId)) {
        firstPlans.set(studentId, syncStudent(studentId).finally(() => firstPlans.delete(studentId)));
    }
    return firstPlans.get(studentId);
};

export const latestPlan = async (studentId) => {
    try {
        return await engine(`/plans/${studentId}`);
    } catch (error) {
        if (error.statusCode !== 404) throw error;
        return (await firstPlan(studentId)).version;
    }
};

export const applyNewAnswers = async (studentId, sources, trigger, sessionId = null) => {
    await latestPlan(studentId);
    const { rows } = await pool.query(
        `UPDATE student_events SET applied = true WHERE student_id = $1 AND source = ANY($2) AND NOT applied
           AND ($3::text IS NULL OR session_id = $3) RETURNING event`, [studentId, sources, sessionId]);
    if (!rows.length) return { version: null, diff: null };
    const out = await engine(`/plans/${studentId}/adapt`, { method: "POST", body: { events: rows.map((r) => r.event), trigger } });
    return { version: out.version, diff: out.diff };
};

export const setHours = async (studentId, value, trigger = "hours_changed") => {
    const row = await requireProfile(studentId);
    const hours = Number(value);
    if (value === null || value === undefined || !Number.isFinite(hours) || hours < 0 || hours > 40) {
        throw fail("Hours per week must be between 0 and 40.");
    }
    await saveProfile(studentId, { ...row.profile, constraints: { ...row.profile.constraints, hours_per_week: hours } });
    return (await syncStudent(studentId, trigger)).version;
};

export const setGoal = async (studentId, goalId) => {
    const row = await requireProfile(studentId);
    if (!findGoal(goalId)) throw fail("That goal is not in the list.");
    await saveProfile(studentId, { ...row.profile, goal_id: goalId });
    if (goalId !== row.profile.goal_id) await pool.query("UPDATE student_profiles SET extras = extras - 'goal_text' WHERE student_id = $1", [studentId]);
    return (await syncStudent(studentId, "goal_changed")).version;
};
