import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import { dictateEnabled, dictateNote, listNotes, saveNote } from "../services/studyNotes.service.js";

const router = express.Router();
const dictateLimit = perStudent(12, "You've recorded several notes this hour. You can still type a note.");

router.get("/", requireAuth, async (req, res) => {
    res.json({ notes: await listNotes(req.user.id), dictate: dictateEnabled() });
});

router.post("/", requireAuth, async (req, res) => {
    res.status(201).json(await saveNote(req.user.id, req.body || {}));
});

router.post("/dictate", requireAuth, (req, res, next) => {
    if (!dictateEnabled()) return res.status(503).json({ message: "Note dictation is off. You can still type." });
    next();
}, dictateLimit, dailySarvamLimit, async (req, res) => {
    res.json(await dictateNote(req.body || {}));
});

export default router;
