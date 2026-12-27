import test from "node:test";
import assert from "node:assert/strict";
import { explainInLanguage } from "../services/translation.service.js";

const shout = async (text) => text.toUpperCase();
const boom = async () => { throw new Error("translator down"); };

test("English explanations never call the translator", async () => {
    assert.deepEqual(await explainInLanguage("Hello world", "en-IN", boom),
        { text: "Hello world", language: "en-IN", translated: true });
    assert.deepEqual(await explainInLanguage("Hello world", "xx-XX", boom),
        { text: "Hello world", language: "en-IN", translated: true });
});

test("a lesson explanation is translated into the student's language", async () => {
    assert.deepEqual(await explainInLanguage("append adds one item", "hi-IN", shout),
        { text: "APPEND ADDS ONE ITEM", language: "hi-IN", translated: true });
});

test("translator failure keeps the English text instead of losing the explanation", async () => {
    assert.deepEqual(await explainInLanguage("append adds one item", "ta-IN", boom),
        { text: "append adds one item", language: "en-IN", translated: false });
});

test("empty explain requests translate nothing", async () => {
    assert.deepEqual(await explainInLanguage("  ", "hi-IN", shout),
        { text: "", language: "en-IN", translated: false });
});
