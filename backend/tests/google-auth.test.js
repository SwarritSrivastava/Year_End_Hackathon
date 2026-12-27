import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import { OAuth2Client } from "google-auth-library";
import pool from "../config/db.js";
import appRoutes from "../router/app.routes.js";
import {
    connectGoogleStudent,
    googleIdentityFromClaims,
    signInGoogleStudent,
    verifyGoogleSignIn
} from "../services/google-auth.service.js";
import { signAccessToken } from "../utils/token.util.js";

const VALID_KEY = "a".repeat(64);
const VALID_NONCE = "b".repeat(64);
const TEST_CLIENT_ID = "test.apps.googleusercontent.com";
const TEST_SECRET = "test-jwt-secret-that-is-at-least-32-chars";

function setEnv(t, name, value) {
    const previous = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
    t.after(() => {
        if (previous === undefined) delete process.env[name];
        else process.env[name] = previous;
    });
}

test("Google sign-in stays disabled when no client ID is configured", async (t) => {
    setEnv(t, "GOOGLE_CLIENT_ID", undefined);
    const origin = await startAuthServer(t);

    const response = await fetch(`${origin}/auth/google/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { enabled: false });
    assert.equal(response.headers.has("Set-Cookie"), false);
});

test("Google sign-in issues a path-scoped HttpOnly browser challenge cookie when enabled", async (t) => {
    setEnv(t, "GOOGLE_CLIENT_ID", TEST_CLIENT_ID);
    t.mock.method(pool, "query", async (sql, params) => {
        assert.match(sql, /INSERT INTO google_sign_in_challenges/);
        assert.equal(params[2], null);
        return { rowCount: 1, rows: [] };
    });
    const origin = await startAuthServer(t);

    const response = await fetch(`${origin}/auth/google/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Sec-Fetch-Site": "same-origin" },
        body: "{}"
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    assert.equal(body.enabled, true);
    assert.equal(body.client_id, TEST_CLIENT_ID);
    assert.match(body.nonce, /^[0-9a-f]{64}$/);
    const setCookie = response.headers.get("set-cookie");
    assert.match(setCookie, new RegExp(`^manabi_google_${body.nonce}=[0-9a-f]{64};`));
    assert.match(setCookie, /Path=\/api\/app\/auth\/google/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Strict/i);
});

test("Google sign-in rejects non-JSON and cross-site requests", async (t) => {
    setEnv(t, "GOOGLE_CLIENT_ID", TEST_CLIENT_ID);
    const origin = await startAuthServer(t);

    const nonJson = await fetch(`${origin}/auth/google/challenge`, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: "{}"
    });
    assert.equal(nonJson.status, 403);

    const crossSite = await fetch(`${origin}/auth/google/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Sec-Fetch-Site": "cross-site" },
        body: "{}"
    });
    assert.equal(crossSite.status, 403);
});

test("Google sign-in rejects a credential POST that did not start in this browser", async (t) => {
    setEnv(t, "GOOGLE_CLIENT_ID", TEST_CLIENT_ID);
    const origin = await startAuthServer(t);

    const response = await fetch(`${origin}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: "a.test.token" })
    });

    assert.equal(response.status, 401);
    assert.equal(response.headers.has("Set-Cookie"), false);
});

test("verifyGoogleSignIn consumes a challenge, verifies the token, and rejects bad inputs", async (t) => {
    await assert.rejects(
        () => verifyGoogleSignIn({ browserKey: "bad", nonce: VALID_NONCE, sessionId: null, credential: "tok", clientId: TEST_CLIENT_ID }),
        { statusCode: 401 }
    );
    await assert.rejects(
        () => verifyGoogleSignIn({ browserKey: VALID_KEY, nonce: VALID_NONCE, sessionId: null, credential: "", clientId: TEST_CLIENT_ID }),
        { statusCode: 400 }
    );

    const queryMock = t.mock.method(pool, "query", async () => ({ rows: [] }));
    await assert.rejects(
        () => verifyGoogleSignIn({ browserKey: VALID_KEY, nonce: VALID_NONCE, sessionId: null, credential: "tok", clientId: TEST_CLIENT_ID }),
        { statusCode: 401 }
    );

    queryMock.mock.mockImplementation(async (sql, params) => {
        assert.match(sql, /DELETE FROM google_sign_in_challenges/);
        assert.equal(params[1], "11111111-1111-4111-8111-111111111111");
        assert.equal(params[2], VALID_NONCE);
        return { rows: [{ nonce: VALID_NONCE }] };
    });
    const verifyMock = t.mock.method(OAuth2Client.prototype, "verifyIdToken", async ({ idToken, audience }) => {
        assert.equal(idToken, "good-token");
        assert.equal(audience, TEST_CLIENT_ID);
        return {
            getPayload: () => ({
                sub: "google-sub-1",
                email: "Learner@Example.com",
                email_verified: true,
                name: "Learner",
                nonce: VALID_NONCE
            })
        };
    });

    const identity = await verifyGoogleSignIn({
        browserKey: VALID_KEY,
        nonce: VALID_NONCE,
        sessionId: "11111111-1111-4111-8111-111111111111",
        credential: "good-token",
        clientId: TEST_CLIENT_ID
    });
    assert.deepEqual(identity, { subject: "google-sub-1", email: "learner@example.com", name: "Learner" });

    verifyMock.mock.mockImplementation(async () => {
        throw new Error("invalid signature");
    });
    await assert.rejects(
        () => verifyGoogleSignIn({
            browserKey: VALID_KEY,
            nonce: VALID_NONCE,
            sessionId: "11111111-1111-4111-8111-111111111111",
            credential: "bad-token",
            clientId: TEST_CLIENT_ID
        }),
        { statusCode: 401 }
    );
});

test("a verified Google identity must match the browser challenge and have a verified email", () => {
    const claims = {
        sub: "google-student-id",
        email: "  Student@Example.com  ",
        email_verified: true,
        name: " Student ",
        nonce: "issued-challenge"
    };

    assert.deepEqual(googleIdentityFromClaims(claims, "issued-challenge"), {
        subject: "google-student-id",
        email: "student@example.com",
        name: "Student"
    });
    assert.throws(() => googleIdentityFromClaims(claims, "other-challenge"), { statusCode: 401 });
    assert.throws(() => googleIdentityFromClaims({ ...claims, email_verified: false }, "issued-challenge"), { statusCode: 401 });
});

test("signInGoogleStudent creates new learners, returns existing ones, and blocks password account takeover", async (t) => {
    const created = { id: "student-1", email: "new@example.com", full_name: "New", role: "student" };
    let findCalls = 0;
    const queryMock = t.mock.method(pool, "query", async (sql) => {
        if (sql.startsWith("SELECT students.*")) {
            findCalls += 1;
            return { rows: findCalls === 1 ? [] : [created] };
        }
        assert.match(sql, /INSERT INTO students \(email, full_name\)/);
        assert.match(sql, /INSERT INTO student_auth_identities/);
        return { rowCount: 1, rows: [] };
    });

    assert.equal(await signInGoogleStudent({ subject: "sub-new", email: "new@example.com", name: "New" }), created);

    // Existing Google identity returns immediately without attempting an insert.
    queryMock.mock.mockImplementation(async (sql) => {
        assert.match(sql, /^SELECT students\.\*/);
        return { rows: [created] };
    });
    assert.equal(await signInGoogleStudent({ subject: "sub-new", email: "new@example.com", name: "New" }), created);

    // Email collision with an existing password account fails with 409.
    queryMock.mock.mockImplementation(async (sql) => {
        if (sql.startsWith("SELECT students.*")) return { rows: [] };
        return { rowCount: 0, rows: [] };
    });
    await assert.rejects(
        () => signInGoogleStudent({ subject: "sub-other", email: "taken@example.com", name: "Other" }),
        { statusCode: 409 }
    );

    // Concurrent insert race on the identity primary key re-reads and returns the winning student.
    let raceLookups = 0;
    queryMock.mock.mockImplementation(async (sql) => {
        if (sql.startsWith("SELECT students.*")) {
            raceLookups += 1;
            return { rows: raceLookups === 1 ? [] : [created] };
        }
        throw Object.assign(new Error("duplicate key"), { code: "23505", constraint: "student_auth_identities_pkey" });
    });
    assert.equal(await signInGoogleStudent({ subject: "sub-new", email: "new@example.com", name: "New" }), created);
});

test("connectGoogleStudent links matching accounts idempotently and rejects mismatches or duplicates", async (t) => {
    const queryMock = t.mock.method(pool, "query", async (sql) => {
        assert.match(sql, /INSERT INTO student_auth_identities/);
        assert.match(sql, /password_hash IS NOT NULL/);
        return { rowCount: 1, rows: [] };
    });
    await connectGoogleStudent("student-1", { subject: "sub-1", email: "me@example.com" });

    // Already connected to the same student is a no-op.
    queryMock.mock.mockImplementation(async (sql) => {
        if (sql.startsWith("INSERT INTO student_auth_identities")) return { rowCount: 0, rows: [] };
        return { rows: [{ id: "student-1" }] };
    });
    await connectGoogleStudent("student-1", { subject: "sub-1", email: "me@example.com" });

    // Mismatched email or identity already bound to another student fails with 409.
    queryMock.mock.mockImplementation(async (sql) => {
        if (sql.startsWith("INSERT INTO student_auth_identities")) return { rowCount: 0, rows: [] };
        return { rows: [{ id: "student-2" }] };
    });
    await assert.rejects(
        () => connectGoogleStudent("student-1", { subject: "sub-2", email: "other@example.com" }),
        { statusCode: 409 }
    );
});

test("Google link endpoints require an eligible authenticated student session", async (t) => {
    setEnv(t, "GOOGLE_CLIENT_ID", TEST_CLIENT_ID);
    setEnv(t, "JWT_SECRET", TEST_SECRET);
    const origin = await startAuthServer(t);

    const unauth = await fetch(`${origin}/auth/google/link`);
    assert.equal(unauth.status, 401);

    const token = signAccessToken({ id: "11111111-1111-4111-8111-111111111111", email: "s@example.com", role: "student", token_version: 0 });
    const queryMock = t.mock.method(pool, "query", async (sql) => {
        if (sql.includes("revoked_tokens")) return { rows: [{ role: "student", token_version: 0, demo: false, revoked: false }] };
        if (sql.includes("student_auth_identities")) return { rowCount: 1, rows: [{ "?column?": 1 }] };
        throw new Error(`unexpected query: ${sql}`);
    });

    const connected = await fetch(`${origin}/auth/google/link`, { headers: { Cookie: `token=${token}` } });
    assert.equal(connected.status, 200);
    assert.deepEqual(await connected.json(), { enabled: true, connected: true });

    // Demo accounts see disabled status and cannot start a link challenge.
    queryMock.mock.mockImplementation(async () => ({ rows: [{ role: "student", token_version: 0, demo: true, revoked: false }] }));
    const demoStatus = await fetch(`${origin}/auth/google/link`, { headers: { Cookie: `token=${token}` } });
    assert.equal(demoStatus.status, 200);
    assert.deepEqual(await demoStatus.json(), { enabled: false, connected: false });

    const demoChallenge = await fetch(`${origin}/auth/google/link/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: `token=${token}` },
        body: "{}"
    });
    assert.equal(demoChallenge.status, 403);
});

async function startAuthServer(t) {
    const app = express();
    app.use(express.json(), cookieParser(), appRoutes);
    app.use((error, _req, res, _next) => res.sendStatus(error.statusCode ?? 500));
    const server = app.listen(0, "127.0.0.1");
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await once(server, "listening");
    return `http://127.0.0.1:${server.address().port}`;
}
