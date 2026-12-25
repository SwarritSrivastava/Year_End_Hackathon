import assert from "node:assert/strict";
import test from "node:test";
import { importDocument, readDocumentImport, documentText } from "../services/documentImport.service.js";

test("repeated PDF submissions reuse the owner's job without submitting twice", async () => {
    const upload = { pdf: Buffer.from("%PDF-1.7\nsample").toString("base64"), language: "hi-IN" };
    const existing = { id: "import-id", status: "pending", language: "hi-IN" };
    const query = async (sql, args) => {
        assert.equal(args[0], "student");
        if (sql.includes("INSERT")) return { rows: [] };
        assert.match(sql, /WHERE student_id = \$1 AND fingerprint = \$2/);
        return { rows: [existing] };
    };
    assert.deepEqual(await importDocument("student", upload, query, async () => assert.fail("duplicate submission")), existing);
});

test("an import owned by someone else never reaches the provider", async () => {
    await assert.rejects(() => readDocumentImport("other", "d1f23456-1234-1234-1234-000000000001",
        async (sql) => {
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
