import { cleanLanguage, ENGLISH } from "../utils/languages.util.js";
import { translateChunk } from "../utils/sarvam.util.js";
import { splitText } from "../utils/splitText.util.js";

const CHUNK_LIMIT = 900;
const PARALLEL = 4;
const FENCE = /(```[\s\S]*?(?:```|$))/;
const LINE_START = /^(\s*(?:#{1,6}\s+|[-*•]\s+|\d+[.)]\s+|>\s+)?)(.*?)(\s*)$/s;
const PROTECTED = /`[^`\n]+`|https?:\/\/[^\s)]+/g;
const HAS_WORDS = /\p{L}/u;

const protect = (line) => {
    const kept = [];
    const text = line.replace(PROTECTED, (match) => {
        kept.push(match);
        return `[${kept.length}]`;
    });
    return { text, kept };
};

const restore = (text, kept) => {
    const seen = new Set();
    const out = text.replace(/\[\s*(\p{Nd}+)\s*\]/gu, (match, digits) => {
        const number = Number([...digits].map((d) => toAscii(d)).join(""));
        if (!kept[number - 1]) return match;
        seen.add(number);
        return kept[number - 1];
    });
    return seen.size === kept.length ? out : null;
};

const toAscii = (digit) => {
    if (digit >= "0" && digit <= "9") return digit;
    let zero = digit.codePointAt(0);
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && digit.codePointAt(0) - zero < 9) zero--;
    return String(digit.codePointAt(0) - zero);
};

const translateLine = async (line, source, target, translate, strict) => {
    const [, prefix, body, suffix] = line.match(LINE_START);
    if (!HAS_WORDS.test(body)) return line;
    const { text, kept } = protect(body);
    if (!HAS_WORDS.test(text)) return line;
    const parts = [];
    for (const part of splitText(text, CHUNK_LIMIT)) parts.push(await translate(part.trim(), source, target));
    const restored = restore(parts.join(" "), kept);
    if (restored === null && strict) throw new Error("Translation did not preserve inline code or links.");
    return `${prefix}${restored ?? body}${suffix}`;
};

const mapLimited = async (items, limit, fn) => {
    const out = new Array(items.length);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (next < items.length) {
            const i = next++;
            out[i] = await fn(items[i]);
        }
    }));
    return out;
};

export const translateText = async (text, source, target, translate = translateChunk, { strict = false } = {}) => {
    const input = String(text || "");
    if (source === target || !input.trim()) return input;
    const pieces = input.split(FENCE).flatMap((block, i) => (i % 2 ? [{ code: block }] : block.split(/(\n)/).map((line) => ({ line }))));
    const out = await mapLimited(pieces, PARALLEL, (piece) =>
        (piece.code !== undefined ? piece.code : translateLine(piece.line, source, target, translate, strict)));
    return out.join("");
};

export const toEnglish = async (text, language) => {
    if (language === ENGLISH) return text;
    try {
        return await translateText(text, language, ENGLISH);
    } catch {
        return text;
    }
};

export const MAX_EXPLAIN_TEXT = 4000;

export const explainInLanguage = async (text, language, translate = translateChunk) => {
    const input = String(text || "").trim().slice(0, MAX_EXPLAIN_TEXT);
    const target = cleanLanguage(language);
    if (!input) return { text: "", language: ENGLISH, translated: false };
    if (target === ENGLISH) return { text: input, language: ENGLISH, translated: true };
    try {
        return { text: await translateText(input, ENGLISH, target, translate), language: target, translated: true };
    } catch {
        return { text: input, language: ENGLISH, translated: false };
    }
};

export const fromEnglish = async (texts, language, options) => {
    if (language === ENGLISH) return { texts, translated: true };
    try {
        return { texts: await Promise.all(texts.map((text) => translateText(text, ENGLISH, language, undefined, options))), translated: true };
    } catch {
        return { texts, translated: false };
    }
};
