import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import { listenToStudent, readRecording, speakToStudent } from "../services/voice.service.js";
import { synthesizeSpeech, transcribeAudio, translateChunk } from "../utils/sarvam.util.js";
import { fromEnglish, toEnglish } from "../services/translation.service.js";
import { perStudent } from "../middleware/sarvamLimits.middleware.js";

const audio = Buffer.from("fake").toString("base64");
const reply = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });

test("recordings are checked before they are sent", () => {
    assert.equal(readRecording({ audio, mime: "audio/webm;codecs=opus" }).extension, "webm");
    assert.throws(() => readRecording({ audio, mime: "text/html" }), /not supported/);
    assert.throws(() => readRecording({ audio: "", mime: "audio/webm" }), /empty/);
    assert.throws(() => readRecording({ audio: "A".repeat(2_000_000), mime: "audio/webm" }), (e) => e.statusCode === 413);
});

test("English auto-detects and a picked language is passed on", async () => {
    const seen = [];
    const fake = async (_, options) => { seen.push(options.language); return { text: "hi", language: "hi-IN" }; };
    assert.deepEqual(await listenToStudent({ audio, mime: "audio/webm", language: "en-IN" }, fake), { text: "hi", language: "hi-IN" });
    await listenToStudent({ audio, mime: "audio/webm", language: "ta-IN" }, fake);
    assert.deepEqual(seen, [null, "ta-IN"]);
});

test("silence gives a helpful error", async () => {
    await assert.rejects(listenToStudent({ audio, mime: "audio/webm" }, async () => ({ text: "" })), (e) => e.statusCode === 422);
});

test("long replies are split and repeats come from the cache", async () => {
    const sizes = [];
    const fake = async (text) => { sizes.push(text.length); return "x"; };
    const text = "A useful sentence. ".repeat(200);
    assert.equal((await speakToStudent({ text, language: "hi-IN" }, fake)).audios.length, 2);
    await speakToStudent({ text, language: "hi-IN" }, fake);
    assert.equal(sizes.length, 2);
    assert.ok(sizes.every((size) => size <= 2400));
});

test("Sarvam failures become a 503 without leaking the key", async () => {
    process.env.SARVAM_API_KEY = "SECRET";
    let calls = 0;
    await assert.rejects(translateChunk("a", "en-IN", "hi-IN", async () => { calls++; return reply(402, {}); }),
        (e) => e.statusCode === 503 && !e.message.includes("SECRET"));
    assert.equal(calls, 1);
});

test("questions going into English use the translator that knows study terms", async () => {
    const models = [];
    const fake = async (_url, options) => { models.push(JSON.parse(options.body).model); return reply(200, { translated_text: "ok" }); };
    await translateChunk("अमूर्तन क्या है?", "hi-IN", "en-IN", fake);
    await translateChunk("What is abstraction?", "en-IN", "hi-IN", fake);
    assert.deepEqual(models, ["sarvam-translate:v1", "mayura:v1"]);
});

test("provider failure logs keep submitted text out of the log", async () => {
    process.env.SARVAM_API_KEY = "SECRET";
    const logged = [];
    const original = console.error;
    console.error = (...args) => logged.push(args.join(" "));
    try {
        await assert.rejects(translateChunk("Submitted phrase marker", "en-IN", "hi-IN", async () => ({
            ok: false, status: 400,
            json: async () => ({}),
            text: async () => JSON.stringify({ error: { code: "invalid_request_error", message: "Submitted phrase marker" } })
        })), (e) => e.statusCode === 503);
    } finally {
        console.error = original;
    }
    assert.match(logged.join("\n"), /invalid_request_error/);
    assert.doesNotMatch(logged.join("\n"), /Submitted phrase marker/);
});

test("a busy Sarvam service is retried once", async () => {
    process.env.SARVAM_API_KEY = "SECRET";
    let calls = 0;
    const out = await synthesizeSpeech("hi", "en-IN", async () => (++calls === 1 ? reply(429, {}) : reply(200, { audios: ["ok"] })));
    assert.equal(out, "ok");
    assert.equal(calls, 2);
});

test("a missing key fails cleanly and chat falls back to English", async () => {
    delete process.env.SARVAM_API_KEY;
    await assert.rejects(transcribeAudio(Buffer.from("a"), { mime: "audio/webm", extension: "webm" }), (e) => e.statusCode === 503);
    assert.equal(await toEnglish("नमस्ते", "hi-IN"), "नमस्ते");
    assert.deepEqual(await fromEnglish(["hello"], "hi-IN"), { texts: ["hello"], translated: false });
});

test("limits are counted per student", async () => {
    const app = express();
    app.use((req, res, next) => { req.user = { id: req.headers["x-student"] }; next(); });
    app.get("/", perStudent(1, "slow down"), (req, res) => res.json({ ok: true }));
    const server = http.createServer(app).listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const get = (student) => fetch(`http://127.0.0.1:${server.address().port}/`, { headers: { "x-student": student } }).then((r) => r.status);
    assert.deepEqual([await get("a"), await get("a"), await get("b")], [200, 429, 200]);
    server.closeAllConnections();
    server.close();
});
