import { createHash, randomBytes } from "node:crypto";
import pool from "../config/db.js";
import {
    connectStudentWithIdentity,
    providerAccountConnected,
    signInStudentWithIdentity
} from "./provider-auth.service.js";

export const GITHUB_CHALLENGE_MAX_AGE_MS = 10 * 60 * 1000;
export const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_USER_URL = "https://api.github.com/user";
const GITHUB_EMAILS_URL = "https://api.github.com/user/emails";

const fail = (message, statusCode, code) => Object.assign(new Error(message), { statusCode, code });
const invalid = (code = "invalid-identity") => fail("GitHub sign-in could not be verified. Try again.", 401, code);
const randomKey = () => randomBytes(32).toString("hex");
const keyHash = (key) => createHash("sha256").update(key).digest("hex");
const validKey = (key) => typeof key === "string" && /^[0-9a-f]{64}$/.test(key);

export function githubIdentityFromProfile(user, emails) {
    if (!Number.isSafeInteger(user?.id) || user.id <= 0) throw invalid();
    const primary = Array.isArray(emails) ? emails.find((entry) => entry?.primary === true && entry.verified === true) : undefined;
    const email = typeof primary?.email === "string" ? primary.email.trim().toLowerCase() : "";
    if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw invalid("no-verified-email");
    }
    const name = typeof user.name === "string" && user.name.trim()
        ? user.name.trim().slice(0, 150)
        : String(user.login ?? "").trim().slice(0, 150) || email.split("@")[0].slice(0, 150);
    return { subject: String(user.id), email, name };
}

export async function exchangeGitHubCode({ code, clientId, clientSecret, redirectUri, codeVerifier, fetchImpl = fetch }) {
    let payload;
    try {
        const response = await fetchImpl(GITHUB_TOKEN_URL, {
            method: "POST",
            headers: { Accept: "application/json", "Content-Type": "application/json" },
            body: JSON.stringify({
                client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri, code_verifier: codeVerifier
            }),
            redirect: "error",
            signal: AbortSignal.timeout(15000)
        });
        payload = response.ok ? await response.json() : null;
    } catch {
        payload = null;
    }
    if (typeof payload?.access_token !== "string" || !payload.access_token || payload.error) throw invalid("exchange-failed");
    return payload.access_token;
}

export async function fetchGitHubIdentity(accessToken, fetchImpl = fetch) {
    const headers = {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${accessToken}`,
        "User-Agent": "manabi"
    };
    let user;
    let emails;
    try {
        const [userResponse, emailsResponse] = await Promise.all([
            fetchImpl(GITHUB_USER_URL, { headers, signal: AbortSignal.timeout(15000) }),
            fetchImpl(GITHUB_EMAILS_URL, { headers, signal: AbortSignal.timeout(15000) })
        ]);
        if (!userResponse?.ok || !emailsResponse?.ok) throw invalid();
        user = await userResponse.json();
        emails = await emailsResponse.json();
    } catch (error) {
        if (error.statusCode) throw error;
        throw invalid();
    }
    return githubIdentityFromProfile(user, emails);
}

export async function issueGitHubChallenge({ studentId = null, sessionId = null } = {}) {
    const browserKey = randomKey();
    const state = randomKey();
    await pool.query(
        `WITH expired AS (
             DELETE FROM oauth_sign_in_challenges WHERE expires_at <= now()
         )
         INSERT INTO oauth_sign_in_challenges (browser_key_hash, provider, state_hash, student_id, session_id, expires_at)
         VALUES ($1, $2, $3, $4, $5, now() + $6 * interval '1 millisecond')`,
        [keyHash(browserKey), "github", keyHash(state), studentId, sessionId, GITHUB_CHALLENGE_MAX_AGE_MS]
    );
    return { browserKey, state, codeChallenge: createHash("sha256").update(browserKey).digest("base64url") };
}

export async function consumeGitHubChallenge({ browserKey, state }) {
    if (!validKey(browserKey) || !validKey(state)) throw invalid("invalid-state");
    const { rows } = await pool.query(
        `DELETE FROM oauth_sign_in_challenges
         WHERE browser_key_hash = $1 AND provider = 'github' AND state_hash = $2 AND expires_at > now()
         RETURNING student_id, session_id`,
        [keyHash(browserKey), keyHash(state)]
    );
    if (!rows[0]) throw invalid("invalid-state");
    return { studentId: rows[0].student_id, sessionId: rows[0].session_id };
}

export const signInGitHubStudent = (identity) => signInStudentWithIdentity("github", "GitHub", identity);

export const githubAccountConnected = (studentId) => providerAccountConnected("github", studentId);

export const connectGitHubStudent = (studentId, identity) => connectStudentWithIdentity("github", "GitHub", studentId, identity);
