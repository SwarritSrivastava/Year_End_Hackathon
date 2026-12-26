import assert from "node:assert/strict";
import test from "node:test";
import { parseEnv } from "../../scripts/doctor.mjs";

test("parses .env lines with quotes, export prefixes and comments", () => {
    const env = parseEnv([
        "# comment",
        "SARVAM_API_KEY=abc123",
        'SARVAM_CHAT_MODEL="sarvam-105b"',
        "export FRONTEND_PORT=3000",
        "EMPTY=",
        "not an assignment",
    ].join("\n"));
    assert.equal(env.SARVAM_API_KEY, "abc123");
    assert.equal(env.SARVAM_CHAT_MODEL, "sarvam-105b");
    assert.equal(env.FRONTEND_PORT, "3000");
    assert.equal(env.EMPTY, "");
    assert.equal(env.not, undefined);
});
