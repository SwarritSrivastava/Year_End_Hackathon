import assert from "node:assert/strict";
import test from "node:test";
import { dubbingExports, validateLessonAudio } from "../services/lessonDubbing.service.js";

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
