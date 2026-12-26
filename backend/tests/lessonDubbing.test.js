import assert from "node:assert/strict";
import test from "node:test";
import {
    dubbingExports, generateLessonIntroAudio, LESSON_INTRO_TEXT, resumeLessonDub, startLessonDub, validateLessonAudio
} from "../services/lessonDubbing.service.js";

test("dubbing export selection excludes stale, unfinished and unrelated assets", () => {
    const entry = { target_language: "hi-IN", export_type: "audio", status: "completed", download_url: "https://storage.example/audio.wav" };
    const result = dubbingExports({ data: { exports: [
        entry,
        { ...entry, export_type: "srt", is_stale: true },
        { ...entry, target_language: "ta-IN", status: "in_progress" },
        { ...entry, target_language: "fr-FR" },
        { ...entry, target_language: "ta-IN", download_url: "http://storage.example/audio.wav" }
    ] } });
    assert.deepEqual(result, { "hi-IN:audio": "https://storage.example/audio.wav" });
});

test("invalid and too-short lesson audio cannot be sent to Content Studio", () => {
    assert.throws(() => validateLessonAudio(Buffer.from("not a wave").toString("base64")), { statusCode: 400 });
    const bytes = Buffer.alloc(46);
    bytes.write("RIFF", 0);
    bytes.write("WAVEfmt ", 8);
    bytes.writeUInt32LE(16, 16);
    bytes.writeUInt16LE(1, 20);
    bytes.writeUInt16LE(1, 22);
    bytes.writeUInt32LE(16000, 24);
    bytes.writeUInt32LE(32000, 28);
    bytes.writeUInt16LE(2, 32);
    bytes.writeUInt16LE(16, 34);
    bytes.write("data", 36);
    bytes.writeUInt32LE(2, 40);
    assert.throws(() => validateLessonAudio(bytes.toString("base64")), { statusCode: 400 });
});

test("a rejected job creation is retryable without releasing an ambiguous submission", async () => {
    for (const [upstreamStatus, expected] of [[429, "submit_failed"], [null, "unknown"]]) {
        let status;
        const query = async (sql, params) => {
            if (sql.includes("INSERT")) return { rows: [{ topic_id: params[0] }] };
            status = params[1];
            return { rows: [] };
        };
        await assert.rejects(startLessonDub(Buffer.alloc(0), query, async () => {
            throw Object.assign(new Error("upstream unavailable"), { upstreamStatus });
        }), { statusCode: 503 });
        assert.equal(status, expected);
    }
});

test("resuming a dub only starts the existing job when the provider says it has not started", async () => {
    for (const remote of ["not_started", "queued"]) {
        const requested = [];
        const result = await resumeLessonDub(async () => ({ rows: [{ provider_job_id: "existing-job" }] }), async (path) => {
            requested.push(path);
            return { data: { status: remote } };
        });
        const expected = ["/dubbing/jobs/existing-job/live-status"];
        if (remote === "not_started") expected.push("/dubbing/jobs/existing-job/start");
        assert.deepEqual(requested, expected);
        assert.equal(result.status, "processing");
    }
});

const validWav = (rate = 16000, seconds = 1) => {
    const payload = rate * seconds * 2;
    const bytes = Buffer.alloc(44 + payload);
    bytes.write("RIFF", 0);
    bytes.write("WAVEfmt ", 8);
    bytes.writeUInt32LE(16, 16);
    bytes.writeUInt16LE(1, 20);
    bytes.writeUInt16LE(1, 22);
    bytes.writeUInt32LE(rate, 24);
    bytes.writeUInt32LE(rate * 2, 28);
    bytes.writeUInt16LE(2, 32);
    bytes.writeUInt16LE(16, 34);
    bytes.write("data", 36);
    bytes.writeUInt32LE(payload, 40);
    return bytes;
};

test("generated intro audio is synthesized in English and validated as WAV", async () => {
    const calls = [];
    const bytes = await generateLessonIntroAudio(async (text, language) => {
        calls.push([text, language]);
        return validWav().toString("base64");
    });
    assert.deepEqual(calls, [[LESSON_INTRO_TEXT, "en-IN"]]);
    assert.equal(bytes.length, 44 + 32000);
});

test("generated intro audio rejects non-WAV synthesis output", async () => {
    await assert.rejects(
        generateLessonIntroAudio(async () => Buffer.from("not a wave").toString("base64")),
        { statusCode: 400 });
});
