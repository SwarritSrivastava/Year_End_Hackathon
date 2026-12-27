import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { googleAuthLimit } from "../middleware/sarvamLimits.middleware.js";
import { sendStudentSession } from "../services/auth.service.js";
import {
    connectGoogleStudent,
    googleAccountConnected,
    GOOGLE_CHALLENGE_MAX_AGE_MS,
    issueGoogleChallenge,
    signInGoogleStudent,
    verifyGoogleSignIn
} from "../services/google-auth.service.js";
import { tokenCookieOptions } from "../utils/token.util.js";

const router = express.Router();
const challengeCookie = (nonce) => `manabi_google_${nonce}`;
const cookieOptions = () => ({ ...tokenCookieOptions(), path: "/api/app/auth/google" });
const googleClientId = () => process.env.GOOGLE_CLIENT_ID?.trim();
const eligible = (user) => user.role === "student" && !user.demo;

router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

function requireJson(req, res, next) {
    const fetchSite = req.get("Sec-Fetch-Site");
    if (!req.is("application/json") || (fetchSite && fetchSite !== "same-origin")) {
        return res.status(403).json({ message: "Start Google sign-in from Manabi." });
    }
    next();
}

function requireEligible(req, res, next) {
    if (!eligible(req.user)) return res.status(403).json({ message: "Google can only be connected to a personal student account." });
    next();
}

async function challenge(req, res) {
    const clientId = googleClientId();
    if (!clientId) return res.json({ enabled: false });
    const { browserKey, nonce } = await issueGoogleChallenge(req.user?.jti ?? null);
    res.cookie(challengeCookie(nonce), browserKey, { ...cookieOptions(), maxAge: GOOGLE_CHALLENGE_MAX_AGE_MS });
    res.json({ enabled: true, client_id: clientId, nonce });
}

async function verifiedIdentity(req, res) {
    const clientId = googleClientId();
    if (!clientId) throw Object.assign(new Error("Google sign-in is not enabled."), { statusCode: 404 });
    const nonce = req.body?.nonce;
    const cookieName = typeof nonce === "string" && /^[0-9a-f]{64}$/.test(nonce) ? challengeCookie(nonce) : null;
    const browserKey = cookieName && req.cookies[cookieName];
    if (browserKey) res.clearCookie(cookieName, cookieOptions());
    return verifyGoogleSignIn({ browserKey, nonce, sessionId: req.user?.jti ?? null, credential: req.body?.credential, clientId });
}

router.post("/challenge", requireJson, googleAuthLimit, challenge);
router.post("/", requireJson, googleAuthLimit, async (req, res) => {
    const identity = await verifiedIdentity(req, res);
    sendStudentSession(res, await signInGoogleStudent(identity));
});

router.get("/link", requireAuth, async (req, res) => {
    const enabled = Boolean(googleClientId()) && eligible(req.user);
    res.json({ enabled, connected: enabled && await googleAccountConnected(req.user.id) });
});
router.post("/link/challenge", requireJson, requireAuth, requireEligible, googleAuthLimit, challenge);
router.post("/link", requireJson, requireAuth, requireEligible, googleAuthLimit, async (req, res) => {
    const identity = await verifiedIdentity(req, res);
    await connectGoogleStudent(req.user.id, identity);
    res.json({ connected: true });
});

export default router;
