import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import {
    coachingChoice, coachingFollowUp, coachingLanguage, coachingPracticeGrade, coachingReply,
    coachingStarter, explainCoachingChoice, gradeCoachingFollowUp
} from "../services/coaching.service.js";
import { prismEnabled } from "../services/prismFeedback.service.js";
import { ENGLISH } from "../utils/languages.util.js";

const router = express.Router();
const limit = perStudent(30, "You have tried several coaching questions. Take a short break and try again.");

router.use(requireAuth, (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
});

router.get("/", (_req, res) => res.json(coachingStarter()));

const ifProviderNeeded = (needsPrism = () => false) => (req, res, next) => {
    if (coachingLanguage(req.body?.language) !== ENGLISH || needsPrism(req.body)) {
        return dailySarvamLimit(req, res, next);
    }
    next();
};

router.post("/explain", limit, (req, _res, next) => {
    coachingChoice(req.body?.choice);
    next();
}, ifProviderNeeded(), async (req, res) => {
    res.json(await explainCoachingChoice(req.body.choice, req.body.language));
});

router.post("/follow-up", limit, (req, _res, next) => {
    coachingChoice(req.body?.choice);
    coachingReply(req.body?.answer);
    next();
}, ifProviderNeeded((body) => body.answer !== undefined && prismEnabled()), async (req, res) => {
    res.json(await coachingFollowUp(req.body));
});

router.post("/grade", limit, (req, _res, next) => {
    coachingPracticeGrade(req.body?.id, req.body?.choice);
    next();
}, ifProviderNeeded(), async (req, res) => {
    const { id, choice, language } = req.body;
    res.json(await gradeCoachingFollowUp(id, choice, language));
});

export default router;
