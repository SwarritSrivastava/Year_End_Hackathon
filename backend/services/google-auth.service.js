import { createHash, randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import pool from "../config/db.js";
import {
    connectStudentWithIdentity,
    providerAccountConnected,
    signInStudentWithIdentity
} from "./provider-auth.service.js";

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

export const signInGoogleStudent = (identity) => signInStudentWithIdentity("google", "Google", identity);

export const googleAccountConnected = (studentId) => providerAccountConnected("google", studentId);

export const connectGoogleStudent = (studentId, identity) => connectStudentWithIdentity("google", "Google", studentId, identity);
