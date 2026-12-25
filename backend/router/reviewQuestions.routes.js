import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import { generateReviewQuestions, reviewQuestionsEnabled, reviewSource } from "../services/reviewQuestions.service.js";

const router = express.Router();
const limit = perStudent(8, "You've reached the hourly review-question limit.");

router.get("/", requireAuth, (_req, res) => res.json({ enabled: reviewQuestionsEnabled() }));

router.post("/", requireAuth, (req, res, next) => {
    if (!reviewQuestionsEnabled()) return res.status(503).json({ message: "Review generation is off." });
    if (req.user.demo && req.body?.kind === "note") return res.status(403).json({ message: "Sign in to your own account to review notes." });
    if (!["note", "lesson"].includes(req.body?.kind) || typeof req.body?.id !== "string" || !req.body.id.trim() || req.body.id.length > 100) {
        return res.status(400).json({ success: false, message: "Pick a saved note or lesson." });
    }
    next();
}, limit, async (req, res, next) => {
    res.locals.reviewSource = await reviewSource(req.user.id, req.body);
    next();
}, dailySarvamLimit, async (_req, res) => {
    res.json({ questions: await generateReviewQuestions(res.locals.reviewSource) });
});

export default router;
