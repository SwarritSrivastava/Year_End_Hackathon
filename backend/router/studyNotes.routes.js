import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import { dictateEnabled, dictateNote, listNotesPage, noteForTranslation, noteRecording, saveNote, translateNote } from "../services/studyNotes.service.js";
import { documentImportEnabled, importDocument, latestDocumentImport, readDocumentImport, validateDocument } from "../services/documentImport.service.js";
import { reviewQuestionsEnabled } from "../services/reviewQuestions.service.js";

const router = express.Router();
router.use((_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
const dictateLimit = perStudent(12, "You've recorded several notes this hour. You can still type a note.");
const importLimit = perStudent(4, "You've reached the hourly PDF import limit.");
const importStatusLimit = perStudent(150, "Check your PDF status again in a few minutes.");
const translateLimit = perStudent(8, "You've reached the hourly note translation limit.");

router.use(requireAuth, (req, res, next) => {
    if (req.user.demo) return res.status(403).json({ message: "Sample sessions are temporary. Sign in to your own account to save notes." });
    next();
});

router.get("/", async (req, res) => {
    let cursor = null;
    if (req.query.before !== undefined) {
        const [createdAt, id] = String(req.query.before).split("|");
        const date = new Date(createdAt);
        if (!createdAt || Number.isNaN(date.getTime()) ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || "")) {
            return res.status(400).json({ success: false, message: "That saved-notes page link is invalid." });
        }
        cursor = { created_at: date.toISOString(), id };
    }
    const { notes, nextCursor } = await listNotesPage(req.user.id, cursor);
    res.json({
        notes, next_cursor: nextCursor, dictate: dictateEnabled(),
        document_import: documentImportEnabled(), review_questions: reviewQuestionsEnabled()
    });
});

router.post("/", async (req, res) => {
    res.status(201).json(await saveNote(req.user.id, req.body || {}));
});

router.post("/dictate", (_req, res, next) => {
    if (!dictateEnabled()) return res.status(503).json({ message: "Note dictation is off. You can still type." });
    next();
}, dictateLimit, (req, res, next) => {
    res.locals.recording = noteRecording(req.body || {});
    next();
}, dailySarvamLimit, async (_req, res) => {
    res.json(await dictateNote(res.locals.recording));
});

router.use("/imports", (_req, res, next) => {
    if (!documentImportEnabled()) return res.status(503).json({ message: "PDF import is off. You can still type a note." });
    next();
});

router.get("/imports", async (req, res) => {
    res.json(await latestDocumentImport(req.user.id));
});

router.post("/imports", importLimit, async (req, res, next) => {
    res.locals.document = await validateDocument(req.body || {});
    next();
}, dailySarvamLimit, async (req, res) => {
    res.status(202).json(await importDocument(req.user.id, res.locals.document));
});

router.get("/imports/:id", importStatusLimit, async (req, res) => {
    res.json(await readDocumentImport(req.user.id, req.params.id));
});

router.post("/:id/translate", translateLimit, async (req, res, next) => {
    const target = req.body?.language;
    const note = await noteForTranslation(req.user.id, req.params.id, target);
    if (note.language === target) return res.json({ text: note.text, language: target });
    if (!process.env.SARVAM_API_KEY?.trim()) return res.status(503).json({ message: "Note translation is unavailable." });
    res.locals.translation = { note, target };
    next();
}, dailySarvamLimit, async (_req, res) => {
    const { note, target } = res.locals.translation;
    res.json(await translateNote(note, target));
});

export default router;
