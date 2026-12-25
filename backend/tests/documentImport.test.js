import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { importDocument, readDocumentImport, documentText, validateDocument } from "../services/documentImport.service.js";

const samplePdf = async (pages) => {
    const document = await PDFDocument.create();
    for (let index = 0; index < pages; index++) document.addPage();
    return { pdf: Buffer.from(await document.save()).toString("base64") };
};

test("repeated PDF submissions reuse the owner's job without submitting twice", async () => {
    const upload = await validateDocument({ ...await samplePdf(1), language: "hi-IN" });
    const existing = { id: "import-id", status: "pending", language: "hi-IN" };
    const query = async (sql, args) => {
        assert.equal(args[0], "student");
        if (sql.includes("SET status = CASE")) return { rows: [] };
        assert.match(sql, /WHERE student_id = \$1 AND fingerprint = \$2/);
        return { rows: [existing] };
    };
    assert.deepEqual(await importDocument("student", upload, query, async () => assert.fail("duplicate submission")), existing);
});

test("a compact PDF with too many pages is rejected", async () => {
    await assert.rejects(validateDocument(await samplePdf(9)), { statusCode: 413 });
});

test("a definitively rejected submission can be claimed and sent again", async () => {
    const rejected = { id: "import-id", status: "submit_failed", language: "en-IN" };
    const claimed = { id: "import-id", status: "submitting", language: "en-IN" };
    const saved = { id: "import-id", status: "pending", language: "en-IN" };
    const query = async (sql) => {
        if (sql.includes("provider_job_id = $3")) return { rows: [saved] };
        if (sql.includes("status = 'submit_failed'")) return { rows: [claimed] };
        return { rows: [rejected] };
    };
    const result = await importDocument("student", await validateDocument(await samplePdf(1)), query,
        async (path) => { assert.equal(path, "/doc-ai/v1/job/parse"); return { job_id: "job-2" }; });
    assert.deepEqual(result, saved);
});

test("a new PDF returns the student's active import instead of starting another job", async () => {
    const active = { id: "active-id", status: "pending", language: "en-IN" };
    const query = async (sql) => {
        if (sql.includes("status IN ('submitting', 'pending')")) return { rows: [active] };
        return { rows: [] };
    };
    const result = await importDocument("student", await validateDocument(await samplePdf(1)), query,
        async () => assert.fail("second active submission"));
    assert.deepEqual(result, active);
});

test("status polls inside the cooldown do not call the provider again", async () => {
    const record = {
        id: "d1f23456-1234-1234-1234-000000000001", status: "pending", language: "en-IN",
        provider_job_id: "job-1", last_polled_at: new Date(), submitted_at: new Date(), created_at: new Date()
    };
    const result = await readDocumentImport("student", record.id, async () => ({ rows: [record] }),
        async () => assert.fail("provider polled during cooldown"));
    assert.equal(result.status, "pending");
    assert.equal(result.provider_job_id, undefined);
});

test("a completed import keeps its text after the active job timeout", async () => {
    const record = {
        id: "d1f23456-1234-1234-1234-000000000001", status: "completed", language: "en-IN",
        text: "Keep this note", submitted_at: new Date(0)
    };
    const result = await readDocumentImport("student", record.id, async () => ({ rows: [record] }),
        async () => assert.fail("completed import reached the provider"));
    assert.deepEqual(result, record);
});

test("retrying an older rejected PDF returns the import that won the active slot", async () => {
    const rejected = { id: "rejected-id", status: "submit_failed", language: "en-IN" };
    const active = { id: "active-id", status: "pending", language: "en-IN" };
    const query = async (sql) => {
        if (sql.includes("attempts = attempts + 1")) {
            throw Object.assign(new Error("already active"), { code: "23505", constraint: "study_document_imports_one_active" });
        }
        if (sql.includes("fingerprint = $2")) return { rows: [rejected] };
        return { rows: [active] };
    };
    assert.deepEqual(await importDocument("student", await validateDocument(await samplePdf(1)), query,
        async () => assert.fail("second active submission")), active);
});

test("an import owned by someone else never reaches the provider", async () => {
    await assert.rejects(() => readDocumentImport("other", "d1f23456-1234-1234-1234-000000000001",
        async (sql) => {
            if (sql.includes("SET status = CASE")) return { rows: [] };
            assert.match(sql, /WHERE student_id = \$1 AND id = \$2/);
            return { rows: [] };
        }, async () => assert.fail("unexpected provider call")), { statusCode: 404 });
});

test("document text follows page and block reading order", () => {
    const result = {
        documents: [{ pages: [
            { page_num: 2, blocks: [{ reading_order: 1, text: "last" }] },
            { page_num: 1, blocks: [{ reading_order: 2, text: "middle" }, { reading_order: 1, text: "first" }] }
        ] }]
    };
    assert.equal(documentText(result), "first\n\nmiddle\n\nlast");
});
