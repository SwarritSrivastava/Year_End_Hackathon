import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import pool from "../config/db.js";
import { cleanLanguage } from "../utils/languages.util.js";
import { sarvamRequest } from "../utils/sarvamRequest.js";

const fields = "id, status, language, body AS text, created_at, submitted_at";
const root = "/doc-ai/v1/job";
const MAX_PDF_BYTES = 1_000_000;
const MAX_PAGES = 8;
const completed = new Set(["completed", "partially_completed"]);
const failures = new Set(["failed", "rejected"]);
const activeConflict = (error) => error.code === "23505" && error.constraint === "study_document_imports_one_active";
const queryPool = (...args) => pool.query(...args);
const invalid = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

export const documentImportEnabled = () =>
    process.env.SARVAM_DOCUMENT_AI_ENABLED === "1" && Boolean(process.env.SARVAM_API_KEY?.trim());

export function documentText(result) {
    return (result.documents || []).flatMap((doc) =>
        [...(doc.pages || [])].sort((a, b) => a.page_num - b.page_num).flatMap((page) =>
            [...(page.blocks || [])].sort((a, b) => a.reading_order - b.reading_order)
                .map((block) => typeof block.text === "string" ? block.text.trim() : "").filter(Boolean)))
        .join("\n\n").slice(0, 8000);
}

const expireActiveImports = (studentId, query) => query(
    `UPDATE study_document_imports
     SET status = CASE WHEN provider_job_id IS NULL THEN 'unknown' ELSE 'expired' END
     WHERE student_id = $1 AND (
        (status = 'submitting' AND submitted_at < now() - interval '2 minutes') OR
        (status = 'pending' AND submitted_at < now() - interval '15 minutes')
     )`, [studentId]
);

const activeImport = (studentId, query) => query(
    `SELECT ${fields} FROM study_document_imports WHERE student_id = $1 AND status IN ('submitting', 'pending')`, [studentId]
).then(({ rows }) => rows[0]);

export function countPdfPages(bytes) {
    return new Promise((resolve, reject) => {
        const child = spawn("/bin/sh", ["-c", "ulimit -v 262144 && ulimit -t 3 && exec pdfinfo -"],
            { stdio: ["pipe", "pipe", "pipe"] });
        let output = "";
        let settled = false;
        const finish = (error, value) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (error) reject(error);
            else resolve(value);
        };
        const timer = setTimeout(() => {
            child.kill("SIGKILL");
            finish(invalid("Choose a valid PDF without password protection."));
        }, 4000);
        child.on("error", () => finish(invalid("Choose a valid PDF without password protection.")));
        child.stdout.on("data", (chunk) => {
            output += chunk;
            if (output.length > 65536) child.kill("SIGKILL");
        });
        child.stderr.on("data", () => {});
        child.on("close", (code) => {
            if (code !== 0 || /\nEncrypted:\s+yes/.test(output)) {
                finish(invalid("Choose a valid PDF without password protection."));
                return;
            }
            const match = output.match(/^Pages:\s+(\d+)$/m);
            if (!match) finish(invalid("Choose a valid PDF without password protection."));
            else finish(null, Number(match[1]));
        });
        child.stdin.on("error", () => child.kill("SIGKILL"));
        child.stdin.end(bytes);
    });
}

async function submitReserved(studentId, row, file, language, query, call) {
    const form = new FormData();
    form.append("file", new Blob([file], { type: "application/pdf" }), "study-notes.pdf");
    form.append("language", language);
    form.append("output_format", "json");
    let job;
    try {
        job = await call(`${root}/parse`, { method: "POST", body: form });
    } catch (error) {
        const definitive = [400, 401, 402, 403, 413, 422, 429].includes(error.upstreamStatus);
        await query("UPDATE study_document_imports SET status = $3 WHERE student_id = $1 AND id = $2 AND status IN ('submitting', 'unknown')",
            [studentId, row.id, definitive ? "submit_failed" : "unknown"]);
        throw error;
    }
    if (typeof job?.job_id !== "string" || !job.job_id) {
        await query("UPDATE study_document_imports SET status = 'unknown' WHERE student_id = $1 AND id = $2",
            [studentId, row.id]);
        throw invalid("The PDF submission could not be confirmed.", 503);
    }
    const { rows: [saved] } = await query(
        `UPDATE study_document_imports SET provider_job_id = $3, submitted_at = now(),
           status = CASE WHEN status = 'submitting' THEN 'pending' ELSE 'expired' END
         WHERE student_id = $1 AND id = $2 RETURNING ${fields}`, [studentId, row.id, job.job_id]
    );
    return saved;
}

const byFingerprint = (studentId, fingerprint, query) => query(
    `SELECT ${fields} FROM study_document_imports WHERE student_id = $1 AND fingerprint = $2`, [studentId, fingerprint]
).then(({ rows }) => rows[0]);

async function resumeOrReturn(studentId, row, file, language, query, call) {
    if (row.status !== "submit_failed") return row;
    let claimed;
    try {
        ({ rows: [claimed] } = await query(
            `UPDATE study_document_imports
             SET status = 'submitting', submitted_at = now(), attempts = attempts + 1, last_polled_at = NULL
             WHERE student_id = $1 AND id = $2 AND status = 'submit_failed' RETURNING ${fields}`,
            [studentId, row.id]
        ));
    } catch (error) {
        if (!activeConflict(error)) throw error;
        return await activeImport(studentId, query) ?? row;
    }
    if (claimed) return submitReserved(studentId, claimed, file, language, query, call);
    const { rows: [fresh] } = await query(
        `SELECT ${fields} FROM study_document_imports WHERE student_id = $1 AND id = $2`, [studentId, row.id]
    );
    return fresh;
}

export async function validateDocument(body) {
    if (typeof body.pdf !== "string") throw invalid("Choose a PDF to import.");
    if (body.pdf.length > Math.ceil(MAX_PDF_BYTES / 3) * 4) throw invalid("Choose a PDF under 1 MB.", 413);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body.pdf)) {
        throw invalid("Choose a PDF to import.");
    }
    const file = Buffer.from(body.pdf, "base64");
    if (file.length > MAX_PDF_BYTES) throw invalid("Choose a PDF under 1 MB.", 413);
    if (file.subarray(0, 5).toString() !== "%PDF-") throw invalid("The file is not a PDF.");
    const pageCount = await countPdfPages(file);
    if (pageCount < 1) throw invalid("The PDF must contain at least one page.");
    if (pageCount > MAX_PAGES) throw invalid(`Choose a PDF with at most ${MAX_PAGES} pages.`, 413);
    return { file, language: cleanLanguage(body.language) };
}

export async function importDocument(studentId, { file, language }, query = queryPool, call = sarvamRequest) {
    const fingerprint = createHash("sha256").update(language).update(file).digest("hex");
    await expireActiveImports(studentId, query);
    const existing = await byFingerprint(studentId, fingerprint, query);
    if (existing) return resumeOrReturn(studentId, existing, file, language, query, call);

    const active = await activeImport(studentId, query);
    if (active) return active;

    let reserved;
    try {
        ({ rows: [reserved] } = await query(
            `INSERT INTO study_document_imports (student_id, fingerprint, language, submitted_at, attempts)
             VALUES ($1, $2, $3, now(), 1)
             ON CONFLICT (student_id, fingerprint) DO NOTHING RETURNING ${fields}`,
            [studentId, fingerprint, language]
        ));
    } catch (error) {
        if (!activeConflict(error)) throw error;
        const raced = await byFingerprint(studentId, fingerprint, query);
        if (raced) return resumeOrReturn(studentId, raced, file, language, query, call);
        const current = await activeImport(studentId, query);
        if (current) return current;
        throw invalid("Another import just finished. Choose your PDF again.", 409);
    }
    if (!reserved) {
        const raced = await byFingerprint(studentId, fingerprint, query);
        return resumeOrReturn(studentId, raced, file, language, query, call);
    }
    return submitReserved(studentId, reserved, file, language, query, call);
}

export async function readDocumentImport(studentId, id, query = queryPool, call = sarvamRequest) {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) throw invalid("Import not found.", 404);
    await expireActiveImports(studentId, query);
    const { rows: [record] } = await query(
        `SELECT ${fields}, provider_job_id, last_polled_at FROM study_document_imports WHERE student_id = $1 AND id = $2`,
        [studentId, id]
    );
    if (!record) throw invalid("Import not found.", 404);
    const { provider_job_id: providerId, last_polled_at: lastPolledAt, ...view } = record;
    if (!providerId || !["pending", "expired"].includes(view.status)) return view;
    const polledRecently = lastPolledAt && Date.now() - new Date(lastPolledAt).getTime() < 5000;
    if (polledRecently) return view;
    const { rows: [claimed] } = await query(
        `UPDATE study_document_imports SET last_polled_at = now()
         WHERE student_id = $1 AND id = $2 AND status IN ('pending', 'expired')
           AND (last_polled_at IS NULL OR last_polled_at < now() - interval '5 seconds')
         RETURNING provider_job_id`, [studentId, id]
    );
    if (!claimed) return view;
    const path = `${root}/${encodeURIComponent(claimed.provider_job_id)}`;
    const { status } = await call(`${path}/status`);
    if (!completed.has(status) && !failures.has(status)) return view;
    const text = completed.has(status) ? documentText(await call(`${path}/results`)) : null;
    const { rows: [saved] } = await query(
        `UPDATE study_document_imports SET status = $3, body = $4
         WHERE student_id = $1 AND id = $2 AND status IN ('pending', 'expired') RETURNING ${fields}`, [studentId, id, status, text]
    );
    return saved ?? { ...view, status, text };
}

export async function latestDocumentImport(studentId) {
    await expireActiveImports(studentId, queryPool);
    const { rows: [latest] } = await queryPool(
        `SELECT ${fields} FROM study_document_imports WHERE student_id = $1
         ORDER BY (status IN ('submitting', 'pending')) DESC, submitted_at DESC, id DESC LIMIT 1`,
        [studentId]
    );
    return latest ?? null;
}
