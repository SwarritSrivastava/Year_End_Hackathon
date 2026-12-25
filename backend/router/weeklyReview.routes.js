import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import { draftWeeklyReview, weeklyReviewAgent, weeklyReviewContext } from "../services/weeklyReview.service.js";

const router = express.Router();
const limit = perStudent(4, "You've reached the hourly weekly review limit.");

router.get("/", requireAuth, (_req, res) => res.json({ enabled: Boolean(weeklyReviewAgent()) }));

router.post("/", requireAuth, limit, dailySarvamLimit, async (req, res) => {
    const agent = weeklyReviewAgent();
    if (!agent) return res.status(503).json({ message: "Weekly review drafting is off." });
    res.json(await draftWeeklyReview(agent, await weeklyReviewContext(req.user.id)));
});

export default router;
