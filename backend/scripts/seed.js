import "dotenv/config";
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import pool from "../config/db.js";
import { demoStudents } from "../services/content.service.js";

const run = async () => {
    let added = 0;
    for (const p of demoStudents) {
        const hash = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);
        await pool.query("INSERT INTO students (full_name, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING",
            [p.name, p.email, hash]);
        const { id } = (await pool.query("SELECT id FROM students WHERE email = $1", [p.email])).rows[0];
        const res = await pool.query(
            "INSERT INTO student_profiles (student_id, persona_id, profile, extras) VALUES ($1, $2, $3, $4) ON CONFLICT (student_id) DO NOTHING",
            [id, p.persona_id, JSON.stringify({ ...p.profile, student_id: id }),
                JSON.stringify({ name: p.name, goal_text: p.goal_text, plan_start: new Date().toISOString().slice(0, 10) })]);
        added += res.rowCount;
    }
    console.log(`seed: ${added} new demo student(s)`);

    const email = (process.env.ADMIN_EMAIL || "admin@learning-buddy.local").trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || "";
    if (password.length < 8) {
        console.log("seed: no admin account (set ADMIN_PASSWORD to at least 8 characters to create one)");
        return;
    }
    await pool.query(
        `INSERT INTO students (full_name, email, password_hash, role) VALUES ('Admin', $1, $2, 'admin')
         ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'admin'`,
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
