import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { dailySarvamLimit, perStudent } from "../middleware/sarvamLimits.middleware.js";
import { createTutorUrl, liveTutorConfig } from "../services/liveTutor.service.js";

const router = express.Router();
const limit = perStudent(6, "You've reached the hourly live tutor limit.");

router.get("/", requireAuth, (_req, res) => {
    const config = liveTutorConfig();
    res.set("Cache-Control", "no-store");
    if (!config) return res.json(null);
    const { org_id, workspace_id, app_id, version } = config;
    res.json({ org_id, workspace_id, app_id, version });
});

router.get("/orgs/:org/workspaces/:workspace/apps/:app/url", requireAuth, (req, res, next) => {
    const config = liveTutorConfig();
    if (!config || req.params.org !== config.org_id || req.params.workspace !== config.workspace_id ||
        req.params.app !== config.app_id || req.query.interaction_type !== "call" || req.query.version !== String(config.version)) {
        return res.status(404).json({ message: "Live tutor deployment was not found." });
    }
    res.locals.tutor = config;
    next();
}, limit, dailySarvamLimit, async (_req, res) => {
    res.set("Cache-Control", "no-store").json(await createTutorUrl(res.locals.tutor));
});

export default router;
