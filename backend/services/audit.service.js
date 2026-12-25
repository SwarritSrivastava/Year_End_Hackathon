import pool from "../config/db.js";

export const audit = async (req, { action, target = null, status = "ok", summary = "", details = {}, startedAt }) => {
    try {
        await pool.query(
            `INSERT INTO admin_audit (actor_id, actor_email, action, target, status, summary, details, duration_ms)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [req?.user?.id || null, req?.user?.email || null, action, target, status, summary.slice(0, 2000),
                JSON.stringify(details), startedAt ? Date.now() - startedAt : null]);
    } catch (e) {
        console.error(`admin audit write failed: ${e.message}`);
    }
};

export const listAudit = async ({ limit = 50, before = null, target = null } = {}) =>
    (await pool.query(
        `SELECT id, at, actor_email, action, target, status, summary, details, duration_ms FROM admin_audit
         WHERE ($2::int IS NULL OR id < $2) AND ($3::text IS NULL OR target = $3) ORDER BY id DESC LIMIT $1`,
        [Math.min(200, Math.max(1, Number(limit) || 50)), Number(before) || null, target])).rows;
