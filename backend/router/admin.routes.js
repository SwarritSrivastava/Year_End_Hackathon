import express from "express";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import pool from "../config/db.js";
import { requireAdmin } from "../middleware/auth.middleware.js";
import { loginLimits } from "../middleware/sarvamLimits.middleware.js";
import { audit, listAudit } from "../services/audit.service.js";
import { loginStudent } from "../services/auth.service.js";
import { findGoal, goals, isSkill, lessons, questions, skills } from "../services/content.service.js";
import { embedMissing, embeddingStats } from "../services/lessonSearch.service.js";
import { addEvents, engine, getProfileRow, latestPlan, saveProfile, syncStudent } from "../services/student.service.js";
import { clearAdminCookie, setAdminCookie } from "../utils/token.util.js";
import { adminDubbingRoutes } from "./lessonDubbing.routes.js";

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (message, statusCode = 400, extra = {}) => Object.assign(new Error(message), { statusCode, ...extra });
const here = path.dirname(fileURLToPath(import.meta.url));
const LITELLM_URL = (process.env.LITELLM_URL || "http://litellm:4000").replace(/\/+$/, "");
const percent = (x) => `${Math.round((x ?? 0) * 100)}%`;

const profileOf = async (id) => {
    const row = /^[0-9a-f-]{36}$/i.test(id) ? await getProfileRow(id) : null;
    if (!row) throw bad("No profile for this student.", 404);
    return row;
};

router.post("/login", loginLimits, wrap(async (req, res) => {
    const { token, student } = await loginStudent(req.body || {});
    if (student.role !== "admin") throw bad("This account is not an admin.", 403);
    setAdminCookie(res, token);
    await audit({ user: student }, { action: "admin.login", summary: "Signed in" });
    res.json({ ok: true, email: student.email });
}));

router.post("/logout", (req, res) => {
    clearAdminCookie(res);
    res.json({ ok: true });
});

router.use(requireAdmin);
router.use("/lesson-dub", adminDubbingRoutes);

router.get("/me", (req, res) => res.json({ ok: true, role: req.user.role, email: req.user.email }));

const health = async (name, check) => {
    const started = Date.now();
    try {
        const detail = await check();
        return { name, ok: true, ms: Date.now() - started, detail };
    } catch (error) {
        return { name, ok: false, ms: Date.now() - started, detail: error.message };
    }
};

router.get("/overview", wrap(async (req, res) => {
    const counts = (await pool.query(
        `SELECT (SELECT count(*)::int FROM student_profiles p JOIN students s ON s.id = p.student_id
                 WHERE s.demo_expires_at IS NULL) AS students,
                (SELECT count(*)::int FROM student_profiles WHERE persona_id IS NOT NULL) AS demo_students,
                (SELECT count(*)::int FROM student_events) AS evidence_events`)).rows[0];
    const llm = (await pool.query(
        `SELECT purpose, count(*)::int AS calls, count(*) FILTER (WHERE NOT ok)::int AS failed,
                COALESCE(percentile_disc(0.5) WITHIN GROUP (ORDER BY latency_ms), 0)::int AS p50_ms,
                COALESCE(percentile_disc(0.95) WITHIN GROUP (ORDER BY latency_ms), 0)::int AS p95_ms,
                COALESCE(avg(prompt_tokens), 0)::int AS avg_in, COALESCE(avg(completion_tokens), 0)::int AS avg_out
         FROM llm_calls WHERE at > now() - interval '7 days' GROUP BY purpose ORDER BY calls DESC`)).rows;
    const [services, embeddings, recent] = await Promise.all([
        Promise.all([
            health("Skill engine", async () => { const h = await engine("/health", { timeoutMs: 5000 }); return `${h.students} students, ${h.skills} skills`; }),
            health("LiteLLM proxy", async () => {
                const r = await fetch(`${LITELLM_URL}/health/liveliness`, { signal: AbortSignal.timeout(4000) });
                if (!r.ok) throw new Error(`status ${r.status}`);
                return "reachable";
            }),
            health("Database", async () => { await pool.query("SELECT 1"); return "PostgreSQL"; })
        ]),
        embeddingStats(),
        listAudit({ limit: 8 })
    ]);
    res.json({ counts: { ...counts, skills: skills.length, goals: goals.length, lessons: lessons.length, questions: questions.length },
        services, embeddings, recent, llm });
}));

router.get("/content", (req, res) => res.json({
    goals: goals.map(({ goal_id, name }) => ({ goal_id, name })),
    skills: skills.map((s) => ({ skill_id: s.skill_id, name: s.name, description: s.description, prerequisites: s.prerequisites,
        lessons: lessons.filter((l) => l.skill_id === s.skill_id).length,
        questions: questions.filter((q) => q.skill_id === s.skill_id).length }))
}));

router.get("/students", wrap(async (req, res) => {
    const { rows } = await pool.query(
        `SELECT s.id, s.full_name, s.email, p.profile, p.updated_at, p.persona_id, p.extras,
                (SELECT count(*)::int FROM student_events e WHERE e.student_id = s.id) AS events
         FROM student_profiles p JOIN students s ON s.id = p.student_id
         WHERE s.demo_expires_at IS NULL ORDER BY s.full_name`);
    const plans = new Map((await engine("/plans").catch(() => [])).map((p) => [p.student_id, p]));
    for (const r of rows.filter((x) => !plans.has(x.id))) {
        const v = await latestPlan(r.id).catch((e) => console.warn(`plan for ${r.id}: ${e.message}`));
        if (v) plans.set(r.id, { version: v.version, trigger: v.trigger, readiness: v.plan.readiness });
    }
    res.json(rows.map((r) => {
        const v = plans.get(r.id);
        return {
            student_id: r.id, name: r.extras?.name || r.full_name, email: r.email, persona_id: r.persona_id,
            goal_id: r.profile.goal_id, goal_name: findGoal(r.profile.goal_id)?.name || r.profile.goal_id,
            hours_per_week: r.profile.constraints?.hours_per_week ?? null, events: r.events,
            readiness: v?.readiness ?? null, plan_version: v?.version ?? null, last_trigger: v?.trigger ?? null, updated_at: r.updated_at
        };
    }));
}));

router.get("/students/:id", wrap(async (req, res) => {
    const sid = req.params.id;
    const row = await profileOf(sid);
    const latest = await latestPlan(sid);
    const [student, progress, versions, events, history] = await Promise.all([
        pool.query("SELECT full_name, email FROM students WHERE id = $1", [sid]),
        engine(`/plans/${sid}/progress`),
        engine(`/plans/${sid}/versions`),
        pool.query(
            `SELECT source, count(*)::int AS n, sum(CASE WHEN (event->>'correct')::boolean THEN 1 ELSE 0 END)::int AS correct,
                    max(created_at) AS last FROM student_events WHERE student_id = $1 GROUP BY source ORDER BY source`, [sid]),
        listAudit({ limit: 20, target: sid })
    ]);
    res.json({
        student_id: sid, name: row.extras?.name || student.rows[0].full_name, email: student.rows[0].email, persona_id: row.persona_id,
        profile: row.profile, progress, plan: latest, evidence: events.rows, history,
        versions: versions.map(({ diff, ...v }) => ({ ...v, reasons: diff?.reasons?.slice(0, 6) || [] })).reverse()
    });
}));

const checkPatch = (patch) => {
    const out = {};
    const problems = [];
    const level = (x, what) => {
        const n = Number(x);
        if (!Number.isFinite(n) || n < 0 || n > 1) problems.push(`${what} must be between 0 and 1.`);
        return n;
    };
    const skill = (id) => { if (!isSkill(id)) problems.push(`Skill ${id} is not in the list.`); return id; };
    if (patch.goal_id !== undefined) {
        if (!findGoal(patch.goal_id)) problems.push(`Goal ${patch.goal_id} is not in the list.`);
        out.goal_id = patch.goal_id;
    }
    if (patch.self_declared_skills !== undefined) {
        out.self_declared_skills = Object.fromEntries(Object.entries(patch.self_declared_skills || {})
            .map(([k, v]) => [skill(k), level(v, "Self-rating")]));
    }
    if (patch.diagnostic_scores !== undefined) {
        out.diagnostic_scores = (Array.isArray(patch.diagnostic_scores) ? patch.diagnostic_scores : []).map((d) => ({
            skill_id: skill(d.skill_id), score: level(d.score, "Score"), n_items: Math.max(1, Math.round(Number(d.n_items) || 10)) }));
    }
    if (patch.hours_per_week !== undefined) {
        const h = Number(patch.hours_per_week);
        if (!Number.isFinite(h) || h < 0 || h > 40) problems.push("Hours per week must be 0 to 40.");
        out.constraints = { hours_per_week: h };
    }
    if (problems.length) throw bad(problems.join(" "), 422, { problems });
    return out;
};

router.put("/students/:id/profile", wrap(async (req, res) => {
    const startedAt = Date.now();
    const sid = req.params.id;
    const row = await profileOf(sid);
    const patch = checkPatch(req.body || {});
    const fields = Object.keys(patch).filter((k) => JSON.stringify(row.profile[k]) !== JSON.stringify(patch[k]))
        .map((k) => (k === "constraints" ? "hours_per_week" : k));
    await saveProfile(sid, { ...row.profile, ...patch });
    const { before, version } = await syncStudent(sid, "admin_edit");
    const result = { changed_fields: fields, readiness_before: before?.readiness ?? null, readiness_after: version.plan.readiness,
        version: version.version, diff: version.diff };
    await audit(req, { action: "student.edited", target: sid, startedAt,
        summary: `Edited ${fields.join(", ") || "nothing"}: plan v${result.version}, readiness ${percent(result.readiness_before)} to ${percent(result.readiness_after)}`,
        details: { fields, reasons: version.diff?.reasons?.slice(0, 8) || [] } });
    res.json(result);
}));

router.post("/students/:id/evidence", wrap(async (req, res) => {
    const startedAt = Date.now();
    const sid = req.params.id;
    await profileOf(sid);
    const { skill_id, correct, total, source = "quiz", label = "" } = req.body || {};
    const n = Math.round(Number(total));
    const k = Math.round(Number(correct));
    if (!Number.isInteger(n) || n < 1 || n > 50) throw bad("Total questions must be 1 to 50.");
    if (!Number.isInteger(k) || k < 0 || k > n) throw bad("Correct answers must be between 0 and the total.");
    if (!["quiz", "mock_test", "project_checkpoint", "exercise"].includes(source)) throw bad("Unknown evidence source.");
    if (!isSkill(skill_id)) throw bad(`Skill ${skill_id} is not in the list.`);
    const t0 = Date.now();
    const tag = `admin-${t0}`;
    const right = new Set(Array.from({ length: k }, (_, j) => Math.min(n - 1, Math.floor(((j + 0.5) * n) / k))));
    const events = Array.from({ length: n }, (_, i) => ({
        event_id: `${sid}-${tag}-${i}`, student_id: sid, question_id: `ADMIN-${skill_id}-${tag}-${i}`, skill_id,
        correct: right.has(i), difficulty: "medium", source,
        timestamp: new Date(t0 + i * 60000).toISOString()
    }));
    await latestPlan(sid);
    await addEvents(sid, events, { source, sessionId: tag, applied: true });
    const out = await engine(`/plans/${sid}/adapt`, { method: "POST", body: { events, trigger: "admin_score" } });
    await audit(req, { action: "student.score_added", target: sid, startedAt,
        summary: `Recorded ${source.replace("_", " ")} ${label ? `"${String(label).slice(0, 60)}" ` : ""}on ${skill_id}: ${k}/${n}, plan v${out.version}`,
        details: { skill_id, correct: k, total: n, source, reasons: out.diff?.reasons?.slice(0, 8) || [] } });
    res.json({ version: out.version, diff: out.diff, readiness_after: out.plan.readiness });
}));

router.post("/students/:id/what-if", wrap(async (req, res) => {
    const sid = req.params.id;
    await profileOf(sid);
    const preset = req.body?.preset;
    if (!["strong", "weak"].includes(preset)) throw bad("preset must be strong or weak.");
    await latestPlan(sid);
    const out = await engine(`/plans/${sid}/what-if`, { method: "POST", body: { preset } });
    const quiz = {};
    for (const e of out.events) {
        const row = quiz[e.skill_id] ||= { skill_id: e.skill_id, n: 0, correct: 0 };
        row.n++;
        row.correct += e.correct ? 1 : 0;
    }
    res.json({ preset, quiz: Object.values(quiz), diff: out.diff, readiness_after: out.plan.readiness });
}));

router.post("/embeddings/rebuild", wrap(async (req, res) => {
    const startedAt = Date.now();
    const out = await embedMissing({ force: Boolean(req.body?.force) });
    await audit(req, { action: "lesson_search.rebuilt", startedAt, status: out.error ? "warning" : "ok",
        summary: `Lesson search: ${out.built} of ${out.needed} built${out.error ? ` (stopped: ${out.error})` : ""}`, details: out });
    res.json({ ...out, stats: await embeddingStats() });
}));

router.get("/audit", wrap(async (req, res) => {
    res.json(await listAudit({ limit: req.query.limit, before: req.query.before, target: req.query.target || null }));
}));

let resetting = false;
const runDbReset = () => new Promise((resolve) => {
    const child = spawn("npm", ["run", "db:reset"], { cwd: path.resolve(here, ".."), env: process.env, shell: process.platform === "win32" });
    let log = "";
    child.stdout.on("data", (d) => { log += d; });
    child.stderr.on("data", (d) => { log += d; });
    const timer = setTimeout(() => child.kill("SIGKILL"), 180000);
    child.on("close", (code) => { clearTimeout(timer); resolve({ ok: code === 0, log: log.slice(-3000) }); });
    child.on("error", (e) => { clearTimeout(timer); resolve({ ok: false, log: e.message }); });
});

router.post("/reset", wrap(async (req, res) => {
    if (req.body?.confirm !== "RESET") throw bad("Type RESET to confirm. This deletes every change and every plan.");
    if (resetting) throw bad("A reset is already running.", 409);
    resetting = true;
    try {
        const plans = await engine("/admin/reset", { method: "POST" }).then((r) => ({ status: "ok", detail: `${r.files_removed} plan(s) removed` }))
            .catch((e) => ({ status: "failed", detail: e.message }));
        const db = await runDbReset();
        const search = db.ok ? await embedMissing() : { built: 0, needed: 0, error: "skipped" };
        const steps = [
            { id: "plans", label: "Skill plans", ...plans },
            { id: "database", label: "Database (wipe, migrate, seed)", status: db.ok ? "ok" : "failed", detail: db.ok ? "Restored" : db.log.slice(-600) },
            { id: "search", label: "Lesson search", status: search.error ? "warning" : "ok",
                detail: `${search.built} of ${search.needed} built${search.error ? ` (stopped: ${search.error})` : ""}` }
        ];
        if (db.ok) await audit(null, { action: "system.reset", summary: "Reset to starting data", details: { steps } });
        res.json({ ok: steps.every((x) => x.status !== "failed"), steps, signed_out: db.ok });
    } finally {
        resetting = false;
    }
}));

export default router;
