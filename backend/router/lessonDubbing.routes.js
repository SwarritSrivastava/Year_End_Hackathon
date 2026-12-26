import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import {
    DUB_TOPIC, dubbingEnabled, ensureLessonDubCanStart, lessonDubAsset, lessonDubStatus, publishLessonDub,
    publishedLessonLanguages, resumeLessonDub, startGeneratedLessonDub, startLessonDub, validateLessonAudio
} from "../services/lessonDubbing.service.js";

export const studentDubbingRoutes = express.Router();
export const adminDubbingRoutes = express.Router();
const startLimit = perStudent(3, "You've reached the hourly dubbing limit.");
const viewLimit = perStudent(60, "Too many audio requests. Try again later.");

studentDubbingRoutes.get("/:topic", requireAuth, viewLimit, async (req, res) => {
    res.json({ languages: await publishedLessonLanguages(req.params.topic) });
});

studentDubbingRoutes.get("/:topic/:language/:format", requireAuth, viewLimit, async (req, res) => {
    res.set("Cache-Control", "private, no-store").redirect(await lessonDubAsset(req.params));
});

adminDubbingRoutes.get("/", viewLimit, async (_req, res) => {
    res.json({ topic: DUB_TOPIC, ...await lessonDubStatus() });
});

const requireDubbing = (_req, res, next) => {
    if (!dubbingEnabled()) return res.status(503).json({ message: "Lesson dubbing is off." });
    next();
};

adminDubbingRoutes.post("/", requireDubbing, startLimit, async (req, res, next) => {
    res.locals.audio = validateLessonAudio(req.body?.audio);
    await ensureLessonDubCanStart();
    next();
}, dailySarvamLimit, async (_req, res) => {
    res.status(202).json(await startLessonDub(res.locals.audio));
});

adminDubbingRoutes.post("/generate", requireDubbing, startLimit, async (_req, res, next) => {
    await ensureLessonDubCanStart();
    next();
}, dailySarvamLimit, async (_req, res) => {
    res.status(202).json(await startGeneratedLessonDub());
});

adminDubbingRoutes.post("/resume", requireDubbing, startLimit, async (_req, res) => {
    res.status(202).json(await resumeLessonDub());
});

adminDubbingRoutes.get("/:language/:format", viewLimit, async (req, res) => {
    const { language, format } = req.params;
    res.set("Cache-Control", "private, no-store").redirect(await lessonDubAsset({ topic: DUB_TOPIC, language, format, preview: true }));
});

adminDubbingRoutes.post("/publish", viewLimit, async (_req, res) => {
    res.json({ topic: DUB_TOPIC, ...await publishLessonDub() });
});
