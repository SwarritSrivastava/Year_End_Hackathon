import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import { generateReviewQuestions, reviewQuestionsEnabled, reviewSource } from "../services/reviewQuestions.service.js";

const router = express.Router();
const limit = perStudent(8, "You've reached the hourly review-question limit.");

router.get("/", requireAuth, (_req, res) => res.json({ enabled: reviewQuestionsEnabled() }));

router.post("/", requireAuth, limit, dailySarvamLimit, async (req, res) => {
    if (!reviewQuestionsEnabled()) return res.status(503).json({ message: "Review generation is off." });
    if (req.user.demo && req.body?.kind === "note") return res.status(403).json({ message: "Sign in to your own account to review notes." });
    const source = await reviewSource(req.user.id, req.body || {});
    res.json({ questions: await generateReviewQuestions(source) });
});

export default router;
