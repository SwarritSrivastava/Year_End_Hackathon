import pool from "../config/db.js";

const fail = (message, statusCode, code) => Object.assign(new Error(message), { statusCode, code });

async function findStudentByIdentity(provider, subject) {
    const { rows } = await pool.query(
        `SELECT students.* FROM student_auth_identities
         JOIN students ON students.id = student_auth_identities.student_id
         WHERE provider = $1 AND subject = $2 AND students.role = 'student' AND students.demo_expires_at IS NULL`,
        [provider, subject]
    );
    return rows[0];
}

export async function signInStudentWithIdentity(provider, label, { subject, email, name }) {
    const existing = await findStudentByIdentity(provider, subject);
    if (existing) return existing;

    try {
        await pool.query(
            `WITH new_student AS (
                 INSERT INTO students (email, full_name) VALUES ($1, $2)
                 ON CONFLICT (email) DO NOTHING RETURNING id
             )
             INSERT INTO student_auth_identities (provider, subject, student_id)
             SELECT $3, $4, id FROM new_student`,
            [email, name, provider, subject]
        );
    } catch (error) {
        if (error.code !== "23505" || error.constraint !== "student_auth_identities_pkey") throw error;
    }

    const student = await findStudentByIdentity(provider, subject);
    if (student) return student;
    const signIn = provider === "google" ? "Sign in with your password" : "Sign in with your existing method";
    throw fail(`This email already has a Manabi account. ${signIn}, then connect ${label} under Goal.`, 409, "email-exists");
}

export async function providerAccountConnected(provider, studentId) {
    const { rowCount } = await pool.query(
        "SELECT 1 FROM student_auth_identities WHERE student_id = $1 AND provider = $2",
        [studentId, provider]
    );
    return rowCount > 0;
}

export async function connectStudentWithIdentity(provider, label, studentId, { subject, email }) {
    const { rowCount } = await pool.query(
        `INSERT INTO student_auth_identities (provider, subject, student_id)
         SELECT $2, $3, id FROM students
         WHERE id = $1 AND email = $4 AND role = 'student' AND demo_expires_at IS NULL
           AND ($2 <> 'google' OR password_hash IS NOT NULL)
         ON CONFLICT DO NOTHING`,
        [studentId, provider, subject, email]
    );
    if (rowCount) return;

    const existing = await findStudentByIdentity(provider, subject);
    if (existing?.id === studentId) return;
    throw fail(`Use a ${label} account with the same email as your Manabi account. It must not already be connected to another account.`, 409, "link-failed");
}
