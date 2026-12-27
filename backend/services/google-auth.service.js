import { createHash, randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import pool from "../config/db.js";

export const GOOGLE_CHALLENGE_MAX_AGE_MS = 10 * 60 * 1000;

const verifier = new OAuth2Client();
const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const invalidCredential = () => fail("Google sign-in could not be verified. Try again.", 401);
const randomKey = () => randomBytes(32).toString("hex");
const keyHash = (key) => createHash("sha256").update(key).digest("hex");
const validKey = (key) => typeof key === "string" && /^[0-9a-f]{64}$/.test(key);

export async function issueGoogleChallenge(sessionId) {
    const browserKey = randomKey();
    const nonce = randomKey();
    await pool.query(
        `WITH expired AS (
             DELETE FROM google_sign_in_challenges WHERE expires_at <= now()
         )
         INSERT INTO google_sign_in_challenges (browser_key_hash, nonce, session_id, expires_at)
         VALUES ($1, $2, $3, now() + $4 * interval '1 millisecond')`,
        [keyHash(browserKey), nonce, sessionId, GOOGLE_CHALLENGE_MAX_AGE_MS]
    );
    return { browserKey, nonce };
}

export function googleIdentityFromClaims(claims, expectedNonce) {
    if (!expectedNonce || claims?.nonce !== expectedNonce || typeof claims.sub !== "string" ||
        !claims.sub || claims.sub.length > 255 || claims.email_verified !== true || typeof claims.email !== "string") {
        throw invalidCredential();
    }
    const email = claims.email.trim().toLowerCase();
    if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalidCredential();
    const name = typeof claims.name === "string" ? claims.name.trim().slice(0, 150) : "";
    return { subject: claims.sub, email, name: name || email.split("@")[0].slice(0, 150) };
}

export async function verifyGoogleSignIn({ browserKey, nonce, sessionId, credential, clientId }) {
    if (!validKey(browserKey) || !validKey(nonce)) throw invalidCredential();
    if (typeof credential !== "string" || !credential || credential.length > 12000) {
        throw fail("A Google credential is required.", 400);
    }

    const { rows } = await pool.query(
        `DELETE FROM google_sign_in_challenges
         WHERE browser_key_hash = $1 AND session_id IS NOT DISTINCT FROM $2::uuid AND nonce = $3 AND expires_at > now()
         RETURNING nonce`,
        [keyHash(browserKey), sessionId, nonce]
    );
    if (!rows[0]) throw invalidCredential();

    let claims;
    try {
        const ticket = await verifier.verifyIdToken({ idToken: credential, audience: clientId });
        claims = ticket.getPayload();
    } catch {
        throw invalidCredential();
    }
    return googleIdentityFromClaims(claims, rows[0].nonce);
}

async function findGoogleStudent(subject) {
    const { rows } = await pool.query(
        `SELECT students.* FROM student_auth_identities
         JOIN students ON students.id = student_auth_identities.student_id
         WHERE provider = 'google' AND subject = $1 AND students.role = 'student' AND students.demo_expires_at IS NULL`,
        [subject]
    );
    return rows[0];
}

export async function signInGoogleStudent({ subject, email, name }) {
    const existing = await findGoogleStudent(subject);
    if (existing) return existing;

    try {
        await pool.query(
            `WITH new_student AS (
                 INSERT INTO students (email, full_name) VALUES ($1, $2)
                 ON CONFLICT (email) DO NOTHING RETURNING id
             )
             INSERT INTO student_auth_identities (provider, subject, student_id)
             SELECT 'google', $3, id FROM new_student`,
            [email, name, subject]
        );
    } catch (error) {
        if (error.code !== "23505" || error.constraint !== "student_auth_identities_pkey") throw error;
    }

    const student = await findGoogleStudent(subject);
    if (student) return student;
    throw fail("This email already has a Manabi account. Sign in with your password, then connect Google under Goal.", 409);
}

export async function googleAccountConnected(studentId) {
    const { rowCount } = await pool.query(
        "SELECT 1 FROM student_auth_identities WHERE student_id = $1 AND provider = 'google'",
        [studentId]
    );
    return rowCount > 0;
}

export async function connectGoogleStudent(studentId, { subject, email }) {
    const { rowCount } = await pool.query(
        `INSERT INTO student_auth_identities (provider, subject, student_id)
         SELECT 'google', $2, id FROM students
         WHERE id = $1 AND email = $3 AND role = 'student' AND password_hash IS NOT NULL AND demo_expires_at IS NULL
         ON CONFLICT DO NOTHING`,
        [studentId, subject, email]
    );
    if (rowCount) return;

    const existing = await findGoogleStudent(subject);
    if (existing?.id === studentId) return;
    throw fail("Use a Google account with the same email as your Manabi account. It must not already be connected to another account.", 409);
}
