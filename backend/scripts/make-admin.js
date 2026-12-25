import "dotenv/config";

import pool from "../config/db.js";

const args = process.argv.slice(2);
const revoke = args.includes("--revoke");
const email = args.find((arg) => !arg.startsWith("--"))?.trim().toLowerCase();

const run = async () => {
    try {
        if (!email) {
            console.error("Usage: npm run admin:grant -- <email> [--revoke]");
            process.exitCode = 1;
            return;
        }

        const newRole = revoke ? "student" : "admin";

        const found = await pool.query(
            "SELECT id, email, role FROM students WHERE email = $1",
            [email]
        );

        const account = found.rows[0];

        if (!account) {
            console.error(`No account found with email ${email}. Register it first.`);
            process.exitCode = 1;
            return;
        }

        if (account.role === newRole) {
            console.log(`${email} is already ${newRole}. Nothing changed.`);
            return;
        }

        if (revoke) {
            const admins = await pool.query(
                "SELECT COUNT(*)::int AS count FROM students WHERE role = 'admin'"
            );

            if (admins.rows[0].count <= 1) {
                console.error("Refusing to revoke the last admin.");
                process.exitCode = 1;
                return;
            }
        }

        await pool.query(
            "UPDATE students SET role = $1 WHERE id = $2",
            [newRole, account.id]
        );

        console.log(`${email} is now ${newRole}. Admin-only routes use the new role immediately; the role shown in their login token updates when they log in again.`);
    } catch (error) {
        console.error("Failed to change role:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
};

run();
