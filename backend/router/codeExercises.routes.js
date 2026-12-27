import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { perStudent } from "../middleware/sarvamLimits.middleware.js";
import { assertCodeExerciseOwner, listCodeExerciseProgress, recordCodeExercise } from "../services/codeExercises.service.js";

const router = express.Router();
const limit = perStudent(30, "You've saved several exercises this hour. You can still run your code.");

router.use((_req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });
router.use(requireAuth, (req, _res, next) => {
    assertCodeExerciseOwner(req.get("X-Manabi-Student"), req.user.id);
    next();
});

router.get("/", async (req, res) => {
    res.json({ progress: await listCodeExerciseProgress(req.user.id) });
});

router.post("/attempt", limit, async (req, res) => {
    res.json(await recordCodeExercise(req.user.id, req.body?.exercise_id, req.body?.passed));
});

export default router;
