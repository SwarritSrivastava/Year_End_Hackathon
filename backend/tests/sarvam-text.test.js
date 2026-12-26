import test from "node:test";
import assert from "node:assert/strict";
import { speakable, splitText } from "../utils/splitText.util.js";
import { fromEnglish, toEnglish, translateText } from "../services/translation.service.js";
import { cleanLanguage } from "../utils/languages.util.js";

const shout = async (text) => text.toUpperCase();

test("splitting loses nothing and respects the limit", () => {
    const text = "One sentence here. Another one follows! नमस्ते दुनिया। ".repeat(80);
    const parts = splitText(text, 200);
    assert.equal(parts.join(""), text);
    assert.ok(parts.every((part) => part.length <= 200));
});

test("a text without spaces or an emoji at the edge still splits safely", () => {
    const parts = splitText("😀".repeat(30), 7);
    assert.equal(parts.join(""), "😀".repeat(30));
    assert.ok(parts.every((part) => part.isWellFormed()));
});

test("translation keeps inline code, links, fences and list markers", async () => {
    const text = "- use `for` loops\n\n```python\nprint('hi')\n```\nsee https://a.b/c now";
    assert.equal(await translateText(text, "en-IN", "hi-IN", shout),
        "- USE `for` LOOPS\n\n```python\nprint('hi')\n```\nSEE https://a.b/c NOW");
});

test("native digits in markers are understood", async () => {
    assert.equal(await translateText("use `len`", "en-IN", "hi-IN", async () => "[१] लें"), "`len` लें");
});

test("a line that loses its code stays in English", async () => {
    assert.equal(await translateText("use `len`", "en-IN", "hi-IN", async () => "लें"), "use `len`");
});

test("strict translation rejects a line if it would silently fall back to English", async () => {
    await assert.rejects(translateText("use `len`", "en-IN", "hi-IN", async () => "लें", { strict: true }),
        /preserve inline code/);
});

test("English never calls the translator", async () => {
    assert.equal(await toEnglish("hello", "en-IN"), "hello");
    assert.deepEqual(await fromEnglish(["hello"], "en-IN"), { texts: ["hello"], translated: true });
});

test("speech text drops markdown, code and links", () => {
    assert.equal(speakable("## Next\n- **Joins** and [this](https://x.y)\n```js\n1\n```\n`for` it"),
        "Next\nJoins and this\nfor it");
});

test("unknown languages fall back to English", () => {
    assert.equal(cleanLanguage("fr-FR"), "en-IN");
    assert.equal(cleanLanguage("constructor"), "en-IN");
    assert.equal(cleanLanguage("ta-IN"), "ta-IN");
});
