import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import pool from "../config/db.js";
import { cleanLanguage } from "../utils/languages.util.js";
import { sarvamRequest } from "../utils/sarvamRequest.js";

const fields = "id, status, language, body AS text, created_at";
const root = "/doc-ai/v1/job";
const MAX_PDF_BYTES = 1_000_000;
const completed = new Set(["completed", "partially_completed"]);
const failures = new Set(["failed", "rejected"]);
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

export async function importDocument(studentId, body, query = queryPool, call = sarvamRequest) {
    if (typeof body.pdf !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.pdf)) {
        throw invalid("Choose a PDF to import.");
    }
    const file = Buffer.from(body.pdf, "base64");
    if (file.length > MAX_PDF_BYTES) throw invalid("Choose a PDF under 1 MB.", 413);
    if (file.subarray(0, 5).toString() !== "%PDF-") throw invalid("The file is not a PDF.");
    let pageCount;
    try {
        const pdf = await PDFDocument.load(file, { updateMetadata: false, throwOnInvalidObject: true });
        pageCount = pdf.getPageCount();
    } catch {
        throw invalid("Choose a valid PDF without password protection.");
    }
    if (pageCount < 1) throw invalid("The PDF must contain at least one page.");
    if (pageCount > 8) throw invalid("Choose a PDF with at most 8 pages.", 413);
    const language = cleanLanguage(body.language);
    const fingerprint = createHash("sha256").update(language).update(file).digest("hex");
    const { rows: [reserved] } = await query(
        `INSERT INTO study_document_imports (student_id, fingerprint, language) VALUES ($1, $2, $3)
         ON CONFLICT (student_id, fingerprint) DO NOTHING RETURNING ${fields}`, [studentId, fingerprint, language]
    );
    if (!reserved) {
        const { rows: [existing] } = await query(
            `SELECT ${fields} FROM study_document_imports WHERE student_id = $1 AND fingerprint = $2`, [studentId, fingerprint]
        );
        return existing;
    }
    const form = new FormData();
    form.append("file", new Blob([file], { type: "application/pdf" }), "study-notes.pdf");
    form.append("language", language);
    form.append("output_format", "json");
    let job;
    try {
        job = await call(`${root}/parse`, { method: "POST", body: form });
    } catch (error) {
        const definitive = [400, 401, 402, 403, 413, 422, 429].includes(error.upstreamStatus);
        await query("UPDATE study_document_imports SET status = $3 WHERE student_id = $1 AND id = $2",
            [studentId, reserved.id, definitive ? "failed" : "unknown"]);
        throw error;
    }
    if (typeof job?.job_id !== "string" || !job.job_id) {
        await query("UPDATE study_document_imports SET status = 'unknown' WHERE student_id = $1 AND id = $2",
            [studentId, reserved.id]);
        throw invalid("The PDF submission could not be confirmed.", 503);
    }
    const { rows: [saved] } = await query(
        `UPDATE study_document_imports SET provider_job_id = $3, status = 'pending'
         WHERE student_id = $1 AND id = $2 RETURNING ${fields}`, [studentId, reserved.id, job.job_id]
    );
    return saved;
}

export async function readDocumentImport(studentId, id, query = queryPool, call = sarvamRequest) {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) throw invalid("Import not found.", 404);
    const { rows: [record] } = await query(
        `SELECT ${fields}, provider_job_id FROM study_document_imports WHERE student_id = $1 AND id = $2`,
        [studentId, id]
    );
    if (!record) throw invalid("Import not found.", 404);
    const { provider_job_id: providerId, ...view } = record;
    if (view.status === "submitting" && Date.now() - new Date(view.created_at).getTime() > 120000) {
        return { ...view, status: "unknown" };
    }
    if (view.status !== "pending") return view;
    const path = `${root}/${encodeURIComponent(providerId)}`;
    const { status } = await call(`${path}/status`);
    if (!completed.has(status) && !failures.has(status)) return view;
    const text = completed.has(status) ? documentText(await call(`${path}/results`)) : null;
    const { rows: [saved] } = await query(
        `UPDATE study_document_imports SET status = $3, body = $4
         WHERE student_id = $1 AND id = $2 RETURNING ${fields}`, [studentId, id, status, text]
    );
    return saved;
}

export async function latestDocumentImport(studentId) {
    const { rows: [latest] } = await queryPool(
        `SELECT ${fields} FROM study_document_imports WHERE student_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
        [studentId]
    );
    return latest ?? null;
}
