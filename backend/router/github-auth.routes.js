import { createHash } from "node:crypto";
import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { githubAuthLimit } from "../middleware/sarvamLimits.middleware.js";
import {
    connectGitHubStudent,
    consumeGitHubChallenge,
    exchangeGitHubCode,
    fetchGitHubIdentity,
    GITHUB_AUTHORIZE_URL,
    GITHUB_CHALLENGE_MAX_AGE_MS,
    githubAccountConnected,
    issueGitHubChallenge,
    signInGitHubStudent
} from "../services/github-auth.service.js";
import { setTokenCookie, signAccessToken, tokenCookieOptions } from "../utils/token.util.js";

const router = express.Router();
const callbackPath = "/api/app/auth/github/callback";
const challengeCookie = (state) => typeof state === "string" && /^[0-9a-f]{64}$/.test(state)
    ? `manabi_github_${state}` : null;
const cookieOptions = () => ({ ...tokenCookieOptions(), sameSite: "lax", path: "/api/app/auth/github" });
const eligible = (user) => user.role === "student" && !user.demo;

function githubConfig() {
    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) return null;
    try {
        const origin = new URL(process.env.PUBLIC_ORIGIN?.trim() || "http://localhost:3000");
        const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
        if (origin.href !== `${origin.origin}/` ||
            (origin.protocol !== "https:" && !(loopback && origin.protocol === "http:"))) return null;
        return { clientId, clientSecret, origin: origin.origin, redirectUri: origin.origin + callbackPath };
    } catch {
        return null;
    }
}

// A same-origin request sends the existing Strict session cookie after the provider redirects back.
const completeCallback = `
const params = new URLSearchParams(location.search);
const { code, state, error } = Object.fromEntries(params);
history.replaceState(null, "", location.pathname);
fetch(location.pathname, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, state, error })
}).then(async (response) => {
    if (!response.ok) throw new Error();
    location.replace((await response.json()).destination);
}).catch(() => location.replace("/login?oauth_error=generic"));
`;
const callbackHash = createHash("sha256").update(completeCallback).digest("base64");

router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

function requireEligible(req, res, next) {
    if (!eligible(req.user)) return res.status(403).json({ message: "GitHub can only be connected to a personal student account." });
    next();
}

async function start(req, res, { link }) {
    const config = githubConfig();
    if (!config) return res.status(404).json({ message: "GitHub sign-in is not enabled." });
    const { browserKey, state, codeChallenge } = await issueGitHubChallenge({
        studentId: link ? req.user.id : null,
        sessionId: link ? req.user.jti : null
    });
    res.cookie(challengeCookie(state), browserKey, { ...cookieOptions(), maxAge: GITHUB_CHALLENGE_MAX_AGE_MS });
    const params = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: config.redirectUri,
        scope: "read:user user:email",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256"
    });
    res.redirect(`${GITHUB_AUTHORIZE_URL}?${params}`);
}

function failure(res, code, link = false) {
    return res.json({ destination: link ? `/dashboard/goal?github_error=${code}` : `/login?oauth_error=${code}` });
}

router.get("/status", (_req, res) => res.json({ enabled: Boolean(githubConfig()) }));

router.get("/", githubAuthLimit, (req, res) => start(req, res, { link: false }));

router.get("/link/start", githubAuthLimit, requireAuth, requireEligible, (req, res) => start(req, res, { link: true }));

router.get("/link", requireAuth, async (req, res) => {
    const enabled = Boolean(githubConfig()) && eligible(req.user);
    res.json({ enabled, connected: enabled && await githubAccountConnected(req.user.id) });
});

router.get("/callback", (req, res) => {
    const cookieName = challengeCookie(req.query.state);
    res.set("Referrer-Policy", "no-referrer");
    if (!cookieName || !req.cookies?.[cookieName]) return res.redirect("/login?oauth_error=invalid-state");
    res.set("Content-Security-Policy", `default-src 'none'; script-src 'sha256-${callbackHash}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'`);
    return res.send(`<!doctype html><html lang="en"><meta charset="utf-8"><title>GitHub sign-in | Manabi</title>
<p role="status">Finishing GitHub sign-in…</p><noscript>Enable JavaScript and <a href="/login">try again</a>.</noscript>
<script>${completeCallback}</script></html>`);
});

router.post("/callback", githubAuthLimit, async (req, res, next) => {
    const config = githubConfig();
    if (!config || req.get("Origin") !== config.origin || !req.is("application/json")) {
        return res.sendStatus(403);
    }
    const { state } = req.body ?? {};
    const cookieName = challengeCookie(state);
    const browserKey = cookieName && req.cookies?.[cookieName];
    if (!browserKey) return failure(res, "invalid-state");
    res.clearCookie(cookieName, cookieOptions());

    let challenge;
    try {
        challenge = await consumeGitHubChallenge({ browserKey, state });
    } catch (error) {
        if (error.code === "invalid-state") return failure(res, "invalid-state");
        return next(error);
    }
    res.locals.githubCallback = { config, challenge, browserKey };
    if (challenge.studentId) {
        if (!req.cookies?.token) return failure(res, "session-changed", true);
        return requireAuth(req, res, next);
    }
    next();
}, async (req, res, next) => {
    const { config, challenge, browserKey } = res.locals.githubCallback;
    const link = Boolean(challenge.studentId);
    if (link && (!eligible(req.user) || req.user.id !== challenge.studentId || req.user.jti !== challenge.sessionId)) {
        return failure(res, "session-changed", true);
    }
    const { code, error } = req.body;
    if (error) return failure(res, "access-denied", link);
    if (typeof code !== "string" || !code || code.length > 2048) return failure(res, "exchange-failed", link);

    try {
        const accessToken = await exchangeGitHubCode({ code, ...config, codeVerifier: browserKey });
        const identity = await fetchGitHubIdentity(accessToken);
        if (link) {
            await connectGitHubStudent(challenge.studentId, identity);
            return res.json({ destination: "/dashboard/goal" });
        }
        const student = await signInGitHubStudent(identity);
        setTokenCookie(res, signAccessToken(student));
        return res.json({ destination: "/login?oauth_complete=github" });
    } catch (caught) {
        if (["exchange-failed", "no-verified-email", "invalid-identity", "email-exists", "link-failed"].includes(caught.code)) {
            return failure(res, caught.code, link);
        }
        return next(caught);
    }
});

export default router;
