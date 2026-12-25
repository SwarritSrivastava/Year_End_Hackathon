import assert from "node:assert/strict";
import test from "node:test";
import * as notes from "../services/studyNotes.service.js";

const recording = {
    audio: Buffer.from("recording").toString("base64"),
    mime: "audio/webm;codecs=opus",
    language: "od-IN"
};

test("dictate writes an editable note rather than using the voice-question transcript", async (t) => {
    const previousKey = process.env.SARVAM_API_KEY;
    process.env.SARVAM_API_KEY = "test-key";
    t.after(() => {
        if (previousKey === undefined) delete process.env.SARVAM_API_KEY;
        else process.env.SARVAM_API_KEY = previousKey;
    });

    const result = await notes.dictateNote(notes.noteRecording(recording), async (url, options) => {
        assert.equal(new URL(url).pathname, "/v2/dictate");
        assert.equal(new Headers(options.headers).get("api-subscription-key"), "test-key");
        assert.equal(options.body.get("language_code"), "or-IN");
        assert.equal(await options.body.get("file").text(), "recording");
        return Response.json({ text: "A tidy note.", transcript: "Um a tidy note", language_code: "or-IN", degraded: null });
    });
    assert.deepEqual(result, { text: "A tidy note.", language: "od-IN", degraded: false });
});

test("a degraded dictation keeps the raw transcript available for editing", async (t) => {
    const oldKey = process.env.SARVAM_API_KEY;
    process.env.SARVAM_API_KEY = "test-key";
    t.after(() => {
        if (oldKey === undefined) delete process.env.SARVAM_API_KEY;
        else process.env.SARVAM_API_KEY = oldKey;
    });
    const result = await notes.dictateNote(notes.noteRecording(recording), async () =>
        Response.json({ text: "", transcript: "Raw notes", language_code: "or-IN", degraded: "llm_timeout" }));
    assert.deepEqual(result, { text: "Raw notes", language: "od-IN", degraded: true });
});

test("bad recordings and blank notes are rejected before a provider or database call", async () => {
    const unexpected = async () => assert.fail("unexpected external call");
    assert.throws(() => notes.noteRecording({ ...recording, audio: "???" }), { statusCode: 400 });
    await assert.rejects(() => notes.saveNote("owner", { text: "   " }, unexpected), { statusCode: 400 });
});

test("save uses the authenticated owner and ignores a supplied student id", async () => {
    const result = await notes.saveNote("owner", { text: "  Binary search  ", student_id: "other", language: "ta-IN" },
        async (sql, values) => {
            assert.match(sql, /INSERT INTO study_notes \(student_id, body, language\)/);
            assert.deepEqual(values, ["owner", "Binary search", "ta-IN"]);
            return { rows: [{ id: "note", text: "Binary search", language: "ta-IN" }] };
        });
    assert.equal(result.id, "note");
});

test("note pages return fifty notes with a cursor only when more remain", async () => {
    const rows = Array.from({ length: 51 }, (_, i) => ({
        id: `id-${i}`, text: `note ${i}`, language: "en-IN", created_at: new Date(1_700_000_000_000 - i * 1000)
    }));
    const result = await notes.listNotesPage("owner", null, async (sql, values) => {
        assert.match(sql, /LIMIT 51/);
        assert.deepEqual(values, ["owner"]);
        return { rows };
    });
    assert.equal(result.notes.length, 50);
    assert.equal(result.nextCursor, `${rows[49].created_at.toISOString()}|id-49`);
});

test("note translation keeps the original intact and preserves inline code", async () => {
    const note = await notes.noteForTranslation("owner", "note-id", "hi-IN", async (sql, values) => {
        assert.match(sql, /^SELECT .*WHERE student_id = \$1 AND id::text = \$2/);
        assert.deepEqual(values, ["owner", "note-id"]);
        return { rows: [{ text: "Search with `mid`.", language: "en-IN" }] };
    });
    const result = await notes.translateNote(note, "hi-IN", async () => "[1] से खोजें।");
    assert.deepEqual(result, { text: "`mid` से खोजें।", language: "hi-IN" });
});
