import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import pool from "../config/db.js";
import appRoutes from "../router/app.routes.js";
import {
    connectGitHubStudent,
    consumeGitHubChallenge,
    exchangeGitHubCode,
    fetchGitHubIdentity,
    githubAccountConnected,
    githubIdentityFromProfile,
    issueGitHubChallenge,
    signInGitHubStudent
} from "../services/github-auth.service.js";
import { signAccessToken } from "../utils/token.util.js";

const TEST_CLIENT_ID = "test-github-client";
const TEST_SECRET = "test-jwt-secret-that-is-at-least-32-chars";
const VALID_KEY = "a".repeat(64);
const VALID_STATE = "b".repeat(64);

function setEnv(t, name, value) {
    const previous = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
    t.after(() => {
        if (previous === undefined) delete process.env[name];
        else process.env[name] = previous;
    });
}

test("githubIdentityFromProfile uses the numeric ID and the primary verified email", () => {
    const identity = githubIdentityFromProfile(
        { id: 12345, login: "octocat", name: "  Octo Cat " },
        [
            { email: "secondary@example.com", primary: false, verified: true },
            { email: "Primary@Example.com", primary: true, verified: true }
        ]
    );
    assert.deepEqual(identity, { subject: "12345", email: "primary@example.com", name: "Octo Cat" });
});

test("githubIdentityFromProfile falls back to the login name and rejects unverified or missing profiles", () => {
    assert.equal(
        githubIdentityFromProfile({ id: 7, login: "mono", name: null }, [{ email: "m@example.com", primary: true, verified: true }]).name,
        "mono"
    );
    assert.throws(
        () => githubIdentityFromProfile({ id: 7, login: "mono" }, [{ email: "m@example.com", primary: true, verified: false }]),
        { statusCode: 401 }
    );
    assert.throws(
        () => githubIdentityFromProfile({ login: "mono" }, [{ email: "m@example.com", primary: true, verified: true }]),
        { statusCode: 401 }
    );
});

test("exchangeGitHubCode trades the code for an access token and rejects GitHub errors", async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
        calls.push({ url, init });
        return { ok: true, status: 200, json: async () => ({ access_token: "tok-1" }) };
    };
    const token = await exchangeGitHubCode({
        code: "code-1", clientId: TEST_CLIENT_ID, clientSecret: "secret-1",
        redirectUri: "http://localhost:3000/api/app/auth/github/callback", codeVerifier: VALID_KEY, fetchImpl
    });
    assert.equal(token, "tok-1");
    assert.equal(calls[0].url, "https://github.com/login/oauth/access_token");
    assert.deepEqual(JSON.parse(calls[0].init.body), {
        client_id: TEST_CLIENT_ID, client_secret: "secret-1", code: "code-1",
        redirect_uri: "http://localhost:3000/api/app/auth/github/callback", code_verifier: VALID_KEY
    });

    const failingFetch = async () => ({ ok: true, status: 200, json: async () => ({ error: "bad_verification_code" }) });
    await assert.rejects(
        () => exchangeGitHubCode({ code: "bad", clientId: TEST_CLIENT_ID, clientSecret: "s", redirectUri: "http://x/cb", fetchImpl: failingFetch }),
        { statusCode: 401 }
    );
});

test("fetchGitHubIdentity reads the profile and emails with the access token", async () => {
    const seen = [];
    const fetchImpl = async (url, init) => {
        seen.push({ url, auth: init.headers.Authorization });
        if (url.endsWith("/user/emails")) {
            return { ok: true, json: async () => [{ email: "octo@example.com", primary: true, verified: true }] };
        }
        return { ok: true, json: async () => ({ id: 99, login: "octo", name: "Octo" }) };
    };
    const identity = await fetchGitHubIdentity("tok-1", fetchImpl);
    assert.deepEqual(identity, { subject: "99", email: "octo@example.com", name: "Octo" });
    assert.deepEqual(seen.map((s) => s.url), ["https://api.github.com/user", "https://api.github.com/user/emails"]);
    assert.ok(seen.every((s) => s.auth === "Bearer tok-1"));
});

test("GitHub challenges are stored hashed, provider-scoped, and single-use", async (t) => {
    t.mock.method(pool, "query", async (sql, params) => {
        assert.match(sql, /INSERT INTO oauth_sign_in_challenges/);
        assert.equal(params[1], "github");
        assert.match(params[0], /^[0-9a-f]{64}$/);
        assert.match(params[2], /^[0-9a-f]{64}$/);
        assert.equal(params[3], null);
        assert.equal(params[4], null);
        return { rows: [] };
    });
    const issued = await issueGitHubChallenge();
    assert.match(issued.browserKey, /^[0-9a-f]{64}$/);
    assert.match(issued.state, /^[0-9a-f]{64}$/);

    t.mock.method(pool, "query", async () => ({ rows: [{ student_id: "student-1", session_id: "session-1" }] }));
    assert.deepEqual(
        await consumeGitHubChallenge({ browserKey: VALID_KEY, state: VALID_STATE }),
        { studentId: "student-1", sessionId: "session-1" }
    );

    t.mock.method(pool, "query", async () => ({ rows: [] }));
    await assert.rejects(() => consumeGitHubChallenge({ browserKey: VALID_KEY, state: VALID_STATE }), { statusCode: 401 });
    await assert.rejects(() => consumeGitHubChallenge({ browserKey: "bad", state: VALID_STATE }), { statusCode: 401 });
});

test("signInGitHubStudent creates new learners, returns existing ones, and blocks password account takeover", async (t) => {
    const created = { id: "student-1", email: "new@example.com", full_name: "New", role: "student" };
    let findCalls = 0;
    const queryMock = t.mock.method(pool, "query", async (sql, params) => {
        if (sql.startsWith("SELECT students.*")) {
            findCalls += 1;
            assert.ok(params.includes("github"));
            return { rows: findCalls === 1 ? [] : [created] };
        }
        assert.match(sql, /INSERT INTO students \(email, full_name\)/);
        assert.match(sql, /INSERT INTO student_auth_identities/);
        assert.ok(params.includes("github"));
        return { rowCount: 1, rows: [] };
    });

    assert.equal(await signInGitHubStudent({ subject: "42", email: "new@example.com", name: "New" }), created);

    queryMock.mock.mockImplementation(async (sql) => {
        assert.match(sql, /^SELECT students\.\*/);
        return { rows: [created] };
    });
    assert.equal(await signInGitHubStudent({ subject: "42", email: "new@example.com", name: "New" }), created);

    queryMock.mock.mockImplementation(async (sql) => {
        if (sql.startsWith("SELECT students.*")) return { rows: [] };
        return { rowCount: 0, rows: [] };
    });
    await assert.rejects(
        () => signInGitHubStudent({ subject: "43", email: "taken@example.com", name: "Other" }),
        { statusCode: 409 }
    );
});

test("connectGitHubStudent links matching accounts and rejects mismatches", async (t) => {
    const queryMock = t.mock.method(pool, "query", async (sql, params) => {
        assert.match(sql, /INSERT INTO student_auth_identities/);
        assert.match(sql, /email = \$4/);
        assert.ok(params.includes("github"));
        return { rowCount: 1, rows: [] };
    });
    await connectGitHubStudent("student-1", { subject: "42", email: "me@example.com" });

    queryMock.mock.mockImplementation(async (sql) => {
        if (sql.startsWith("INSERT INTO student_auth_identities")) return { rowCount: 0, rows: [] };
        return { rows: [{ id: "student-2" }] };
    });
    await assert.rejects(
        () => connectGitHubStudent("student-1", { subject: "43", email: "other@example.com" }),
        { statusCode: 409 }
    );

    t.mock.method(pool, "query", async (sql, params) => {
        assert.match(sql, /student_auth_identities/);
        assert.ok(params.includes("github"));
        return { rowCount: 1, rows: [] };
    });
    assert.equal(await githubAccountConnected("student-1"), true);
});

test("GitHub sign-in stays disabled when credentials are not configured", async (t) => {
    setEnv(t, "GITHUB_CLIENT_ID", undefined);
    setEnv(t, "GITHUB_CLIENT_SECRET", undefined);
    const origin = await startAuthServer(t);

    const status = await fetch(`${origin}/auth/github/status`);
    assert.equal(status.status, 200);
    assert.deepEqual(await status.json(), { enabled: false });

    const start = await fetch(`${origin}/auth/github`, { redirect: "manual" });
    assert.equal(start.status, 404);
});

test("GitHub start redirects to GitHub with state, scopes, and a Lax browser cookie", async (t) => {
    setEnv(t, "GITHUB_CLIENT_ID", TEST_CLIENT_ID);
    setEnv(t, "GITHUB_CLIENT_SECRET", "secret-1");
    setEnv(t, "PUBLIC_ORIGIN", "http://localhost:3000");
    t.mock.method(pool, "query", async (sql) => {
        assert.match(sql, /oauth_sign_in_challenges/);
        return { rows: [] };
    });
    const origin = await startAuthServer(t);

    const response = await fetch(`${origin}/auth/github`, { redirect: "manual" });
    assert.equal(response.status, 302);
    const location = new URL(response.headers.get("location"));
    assert.equal(`${location.origin}${location.pathname}`, "https://github.com/login/oauth/authorize");
    assert.equal(location.searchParams.get("client_id"), TEST_CLIENT_ID);
    assert.equal(location.searchParams.get("redirect_uri"), "http://localhost:3000/api/app/auth/github/callback");
    assert.match(location.searchParams.get("scope"), /read:user/);
    assert.match(location.searchParams.get("scope"), /user:email/);
    assert.match(location.searchParams.get("state"), /^[0-9a-f]{64}$/);
    assert.equal(location.searchParams.get("code_challenge_method"), "S256");
    assert.match(location.searchParams.get("code_challenge"), /^[A-Za-z0-9_-]{43}$/);

    const setCookie = response.headers.get("set-cookie");
    assert.match(setCookie, new RegExp(`^manabi_github_${location.searchParams.get("state")}=[0-9a-f]{64};`));
    assert.match(setCookie, /Path=\/api\/app\/auth\/github/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
});

test("GitHub callback without a matching browser challenge redirects back with an error", async (t) => {
    setEnv(t, "GITHUB_CLIENT_ID", TEST_CLIENT_ID);
    setEnv(t, "GITHUB_CLIENT_SECRET", "secret-1");
    t.mock.method(pool, "query", async () => ({ rows: [] }));
    const origin = await startAuthServer(t);

    const response = await fetch(`${origin}/auth/github/callback?code=x&state=${VALID_STATE}`, { redirect: "manual" });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/login?oauth_error=invalid-state");
    assert.equal(response.headers.has("set-cookie"), false);
});

test("GitHub link status requires an eligible authenticated student", async (t) => {
    setEnv(t, "GITHUB_CLIENT_ID", TEST_CLIENT_ID);
    setEnv(t, "GITHUB_CLIENT_SECRET", "secret-1");
    setEnv(t, "JWT_SECRET", TEST_SECRET);
    const origin = await startAuthServer(t);

    const unauth = await fetch(`${origin}/auth/github/link`);
    assert.equal(unauth.status, 401);

    const token = signAccessToken({ id: "11111111-1111-4111-8111-111111111111", email: "s@example.com", role: "student", token_version: 0 });
    t.mock.method(pool, "query", async (sql) => {
        if (sql.includes("revoked_tokens")) return { rows: [{ role: "student", token_version: 0, demo: false, revoked: false }] };
        if (sql.includes("student_auth_identities")) return { rowCount: 1, rows: [{ "?column?": 1 }] };
        throw new Error(`unexpected query: ${sql}`);
    });

    const connected = await fetch(`${origin}/auth/github/link`, { headers: { Cookie: `token=${token}` } });
    assert.equal(connected.status, 200);
    assert.deepEqual(await connected.json(), { enabled: true, connected: true });
});

test("GitHub account linking cannot finish in a different Manabi session", async (t) => {
    setEnv(t, "GITHUB_CLIENT_ID", TEST_CLIENT_ID);
    setEnv(t, "GITHUB_CLIENT_SECRET", "secret-1");
    setEnv(t, "PUBLIC_ORIGIN", "http://localhost:3000");
    setEnv(t, "JWT_SECRET", TEST_SECRET);
    const studentId = "11111111-1111-4111-8111-111111111111";
    const student = { id: studentId, email: "s@example.com", role: "student", token_version: 0 };
    const originalSession = signAccessToken(student);
    const otherSession = signAccessToken(student);
    let sessionId;
    t.mock.method(pool, "query", async (sql, params) => {
        if (sql.includes("revoked_tokens")) return { rows: [{ role: "student", token_version: 0, demo: false, revoked: false }] };
        if (sql.includes("INSERT INTO oauth_sign_in_challenges")) {
            sessionId = params[4];
            return { rows: [] };
        }
        if (sql.includes("DELETE FROM oauth_sign_in_challenges")) {
            return { rows: [{ student_id: studentId, session_id: sessionId }] };
        }
        throw new Error(`unexpected query: ${sql}`);
    });
    const origin = await startAuthServer(t);
    const start = await fetch(`${origin}/auth/github/link/start`, {
        headers: { Cookie: `token=${originalSession}` }, redirect: "manual"
    });
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    const browserCookie = start.headers.get("set-cookie").split(";")[0];
    const callbackUrl = `${origin}/auth/github/callback`;
    const callback = await fetch(`${callbackUrl}?code=example&state=${state}`, {
        headers: { Cookie: browserCookie }, redirect: "manual"
    });
    assert.equal(callback.status, 200);
    assert.match(callback.headers.get("content-type"), /text\/html/);

    const completion = await fetch(callbackUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
            Cookie: `${browserCookie}; token=${otherSession}`
        },
        body: JSON.stringify({ code: "example", state })
    });
    assert.equal(completion.status, 200);
    assert.deepEqual(await completion.json(), { destination: "/dashboard/goal?github_error=session-changed" });
    assert.doesNotMatch(completion.headers.get("set-cookie") || "", /(?:^|, )token=/);
});

test("GitHub callback issues a Manabi session once for a verified GitHub identity", async (t) => {
    setEnv(t, "GITHUB_CLIENT_ID", TEST_CLIENT_ID);
    setEnv(t, "GITHUB_CLIENT_SECRET", "test-secret");
    setEnv(t, "PUBLIC_ORIGIN", "http://localhost:3000");
    setEnv(t, "JWT_SECRET", TEST_SECRET);
    const student = {
        id: "11111111-1111-4111-8111-111111111111", email: "octo@example.com",
        full_name: "Octo", role: "student", token_version: 0
    };
    let pending = true;
    t.mock.method(pool, "query", async (sql) => {
        if (sql.includes("DELETE FROM oauth_sign_in_challenges") && !sql.includes("INSERT")) {
            if (!pending) return { rows: [] };
            pending = false;
            return { rows: [{ student_id: null, session_id: null }] };
        }
        if (sql.startsWith("SELECT students.*")) return { rows: [student] };
        if (sql.includes("revoked_tokens")) return { rows: [{ ...student, name: student.full_name, revoked: false }] };
        throw new Error(`unexpected query: ${sql}`);
    });
    const httpFetch = fetch;
    t.mock.method(globalThis, "fetch", async (url, options) => {
        if (url === "https://github.com/login/oauth/access_token") {
            assert.equal(JSON.parse(options.body).code_verifier, VALID_KEY);
            return Response.json({ access_token: "test-access" });
        }
        if (url === "https://api.github.com/user") return Response.json({ id: 42, name: "Octo" });
        if (url === "https://api.github.com/user/emails") {
            return Response.json([{ email: "octo@example.com", primary: true, verified: true }]);
        }
        return httpFetch(url, options);
    });
    const origin = await startAuthServer(t);
    const callback = () => httpFetch(`${origin}/auth/github/callback`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json", Origin: "http://localhost:3000",
            Cookie: `manabi_github_${VALID_STATE}=${VALID_KEY}`
        },
        body: JSON.stringify({ code: "test-code", state: VALID_STATE })
    });

    const completion = await callback();
    assert.deepEqual(await completion.json(), { destination: "/login?oauth_complete=github" });
    const session = completion.headers.getSetCookie().find((cookie) => cookie.startsWith("token="));
    assert.match(session, /HttpOnly; SameSite=Strict/);
    const me = await httpFetch(`${origin}/auth/me`, { headers: { Cookie: session.split(";")[0] } });
    assert.deepEqual(await me.json(), { student_id: student.id, role: "student", name: "Octo" });

    const replay = await callback();
    assert.deepEqual(await replay.json(), { destination: "/login?oauth_error=invalid-state" });
    assert.ok(!replay.headers.getSetCookie().some((cookie) => cookie.startsWith("token=")));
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
