import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import { dictateEnabled, dictateNote, listNotes, saveNote, translateNote } from "../services/studyNotes.service.js";
import { documentImportEnabled, importDocument, latestDocumentImport, readDocumentImport } from "../services/documentImport.service.js";
import { reviewQuestionsEnabled } from "../services/reviewQuestions.service.js";

const router = express.Router();
const dictateLimit = perStudent(12, "You've recorded several notes this hour. You can still type a note.");
const importLimit = perStudent(4, "You've reached the hourly PDF import limit.");
const importStatusLimit = perStudent(150, "Check your PDF status again in a few minutes.");
const translateLimit = perStudent(8, "You've reached the hourly note translation limit.");

router.use(requireAuth, (req, res, next) => {
    if (req.user.demo) return res.status(403).json({ message: "Sample accounts are shared. Sign in to your own account to save notes." });
    next();
});

router.get("/", async (req, res) => {
    res.json({
        notes: await listNotes(req.user.id), dictate: dictateEnabled(),
        document_import: documentImportEnabled(), review_questions: reviewQuestionsEnabled()
    });
});

router.post("/", async (req, res) => {
    res.status(201).json(await saveNote(req.user.id, req.body || {}));
});

router.post("/dictate", (req, res, next) => {
    if (!dictateEnabled()) return res.status(503).json({ message: "Note dictation is off. You can still type." });
    next();
}, dictateLimit, dailySarvamLimit, async (req, res) => {
    res.json(await dictateNote(req.body || {}));
});

router.use("/imports", (_req, res, next) => {
    if (!documentImportEnabled()) return res.status(503).json({ message: "PDF import is off. You can still type a note." });
    next();
});

router.get("/imports", async (req, res) => {
    res.json(await latestDocumentImport(req.user.id));
});

router.post("/imports", importLimit, dailySarvamLimit, async (req, res) => {
    res.status(202).json(await importDocument(req.user.id, req.body || {}));
});

router.get("/imports/:id", importStatusLimit, async (req, res) => {
    res.json(await readDocumentImport(req.user.id, req.params.id));
});

router.post("/:id/translate", translateLimit, dailySarvamLimit, async (req, res) => {
    res.json(await translateNote(req.user.id, req.params.id, req.body?.language));
});

export default router;
