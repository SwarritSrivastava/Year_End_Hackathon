import { ipKeyGenerator, rateLimit } from "express-rate-limit";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const limiter = (limit, windowMs, keyGenerator, message, options = {}) => rateLimit({
    ...options,
    windowMs,
    limit,
    keyGenerator,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ success: false, message })
});

export const perStudent = (limit, message) => limiter(limit, HOUR, (req) => String(req.user.id), message);

export const wholeAppDaily = (limit, message) => limiter(limit, DAY, () => "app", message);
export const demoLoginLimit = limiter(120, 60 * 1000, () => "sample-login", "Too many sample sessions were opened. Try again in a minute.");
export const googleAuthLimit = limiter(120, 60 * 1000, () => "google-auth", "Too many Google sign-in attempts. Try again in a minute.");

const QUARTER_HOUR = 15 * 60 * 1000;
const failuresOnly = { skipSuccessfulRequests: true };
const address = (req) => ipKeyGenerator(req.ip);
const tooManyLogins = "Too many failed sign-in attempts. Try again in 15 minutes.";

export const failedLoginLimits = (perAccount = 10, perAddress = 50) => [
    limiter(perAddress, QUARTER_HOUR, address, tooManyLogins, failuresOnly),
    limiter(perAccount, QUARTER_HOUR,
        (req) => `${address(req)} ${String(req.body?.email ?? "").trim().toLowerCase().slice(0, 255)}`, tooManyLogins, failuresOnly)
];
export const loginLimits = failedLoginLimits();
export const githubAuthLimit = limiter(120, 60 * 1000, address, "Too many GitHub sign-in attempts. Try again in a minute.");
export const signupLimit = limiter(30, HOUR, address, "Too many accounts were created from this network. Try again in an hour.");

const dailyLimit = Number(process.env.SARVAM_DAILY_LIMIT) || 500;

export const dailySarvamLimit = wholeAppDaily(dailyLimit, "Manabi has reached today's limit. Your plan and practice still work.");
export const chatLimit = perStudent(40, "You have asked a lot in the last hour. Please take a short break and try again.");
export const listenLimit = perStudent(20, "You have used voice replies a lot in the last hour. You can still read them.");
export const speakLimit = perStudent(30, "You have used voice questions a lot in the last hour. You can still type.");
