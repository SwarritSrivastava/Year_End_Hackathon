import { rateLimit } from "express-rate-limit";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const limiter = (limit, windowMs, keyGenerator, message) => rateLimit({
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

const dailyLimit = Number(process.env.SARVAM_DAILY_LIMIT) || 500;

export const dailySarvamLimit = wholeAppDaily(dailyLimit, "Manabi has reached today's limit. Your plan and practice still work.");
export const chatLimit = perStudent(40, "You have asked a lot in the last hour. Please take a short break and try again.");
export const listenLimit = perStudent(20, "You have used voice replies a lot in the last hour. You can still read them.");
export const speakLimit = perStudent(30, "You have used voice questions a lot in the last hour. You can still type.");
