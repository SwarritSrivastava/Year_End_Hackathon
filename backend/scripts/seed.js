import "dotenv/config";
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import pool from "../config/db.js";
import { demoStudents } from "../services/content.service.js";

const run = async () => {
    let added = 0;
    for (const p of demoStudents) {
        const hash = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);
        const res = await pool.query(
            `WITH account AS (
                INSERT INTO students (full_name, email, password_hash)
                SELECT $1, $2, $3 WHERE NOT EXISTS (SELECT 1 FROM student_profiles WHERE persona_id = $4)
                ON CONFLICT (email) DO NOTHING RETURNING id
             )
             INSERT INTO student_profiles (student_id, persona_id, profile, extras)
             SELECT id, $4, $5::jsonb || jsonb_build_object('student_id', id), $6::jsonb FROM account`,
            [p.name, p.email, hash, p.persona_id, JSON.stringify(p.profile),
                JSON.stringify({ name: p.name, goal_text: p.goal_text, plan_start: new Date().toISOString().slice(0, 10) })]);
        added += res.rowCount;
    }
    console.log(`seed: ${added} new demo student(s)`);

    const email = (process.env.ADMIN_EMAIL || "admin@manabi.local").trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || "";
    if (password.length < 8) {
        console.log("seed: no admin account (set ADMIN_PASSWORD to at least 8 characters to create one)");
        return;
    }
    const { rows: [existing] } = await pool.query("SELECT role FROM students WHERE email = $1", [email]);
    if (existing && existing.role !== "admin") {
        console.log(`seed: no admin account (${email} already belongs to an existing student; choose a different ADMIN_EMAIL)`);
        return;
    }
    await pool.query(
        `INSERT INTO students (full_name, email, password_hash, role) VALUES ('Admin', $1, $2, 'admin')
         ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
         WHERE students.role = 'admin'`,
        [email, await bcrypt.hash(password, 10)]);
    console.log(`seed: admin account ${email}`);
};

try {
    await run();
} catch (error) {
    console.error("seed failed:", error);
    process.exitCode = 1;
} finally {
    await pool.end();
}
