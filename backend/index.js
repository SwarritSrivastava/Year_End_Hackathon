import "dotenv/config";
import "./config/env.js";
import express from "express";
import cookieParser from "cookie-parser";
import pool from "./config/db.js";
import appRoutes from "./router/app.routes.js";
import { embedMissing } from "./services/lessonSearch.service.js";
import { cleanExpiredDemoStudents } from "./services/student.service.js";
import { setLlmCallLogger } from "./utils/llm.util.js";

setLlmCallLogger((e) => pool.query(
    `INSERT INTO llm_calls (purpose, student_id, model, ok, latency_ms, prompt_tokens, completion_tokens, error)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [e.purpose, e.studentId, e.model, e.ok, e.latencyMs, e.promptTokens, e.completionTokens, e.error]));

const app = express();
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.use("/api/app", appRoutes);

app.get("/api/health", async (req, res) => {
    await pool.query("SELECT 1");
    res.json({ success: true });
});

app.use((req, res) => res.status(404).json({ success: false, message: "Route not found" }));

app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === "entity.parse.failed") return res.status(400).json({ success: false, message: "Invalid JSON in request body" });
    const status = err.statusCode || 500;
    if (status >= 500) console.error(err);
    const message = err.statusCode ? err.message : "Something went wrong. Please try again.";
    return res.status(status).json({ success: false, message, ...(err.problems ? { problems: err.problems } : {}) });
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    embedMissing({ patient: true })
        .then((r) => r.needed && console.log(`lesson search: built ${r.built} of ${r.needed}${r.error ? ` (stopped: ${r.error})` : ""}`))
        .catch((e) => console.warn(`lesson search: not built (${e.message})`));
    const cleanDemos = async () => {
        try {
            const failed = await cleanExpiredDemoStudents();
            if (failed) console.warn(`Sample session cleanup will retry ${failed} accounts.`);
        } catch (error) {
            console.warn(`Sample session cleanup deferred: ${error.message}`);
        } finally {
            setTimeout(cleanDemos, 5 * 60 * 1000).unref();
        }
    };
    void cleanDemos();
});
