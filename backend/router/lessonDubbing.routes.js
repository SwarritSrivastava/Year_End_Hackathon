import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import {
    DUB_TOPIC, dubbingEnabled, lessonDubAsset, lessonDubStatus, publishLessonDub, publishedLessonLanguages, startLessonDub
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

adminDubbingRoutes.post("/", startLimit, dailySarvamLimit, async (req, res) => {
    if (!dubbingEnabled()) return res.status(503).json({ message: "Lesson dubbing is off." });
    res.status(202).json(await startLessonDub(req.body?.audio));
});

adminDubbingRoutes.get("/:language/:format", viewLimit, async (req, res) => {
    const { language, format } = req.params;
    res.set("Cache-Control", "private, no-store").redirect(await lessonDubAsset({ topic: DUB_TOPIC, language, format, preview: true }));
});

adminDubbingRoutes.post("/publish", viewLimit, async (_req, res) => {
    res.json({ topic: DUB_TOPIC, ...await publishLessonDub() });
});
