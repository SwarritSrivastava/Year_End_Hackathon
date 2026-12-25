import crypto from "node:crypto";
import { ENGLISH, LANGUAGES, cleanLanguage } from "../utils/languages.util.js";
import { synthesizeSpeech, transcribeAudio } from "../utils/sarvam.util.js";
import { speakable, splitText } from "../utils/splitText.util.js";

const MAX_AUDIO_BYTES = 1_400_000;
const SPEECH_LIMIT = 2400;
const MAX_SPEECH_PARTS = 3;
const CACHE_SIZE = 40;
const FORMATS = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav" };

const bad = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const cache = new Map();

export const readRecording = ({ audio, mime }) => {
    const type = String(mime || "").split(";")[0].trim().toLowerCase();
    if (!Object.hasOwn(FORMATS, type)) throw bad("This recording format is not supported.");
    if (typeof audio !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) throw bad("The recording is empty or damaged.");
    const buffer = Buffer.from(audio, "base64");
    if (buffer.length > MAX_AUDIO_BYTES) throw bad("The recording is too long. Keep it under 30 seconds.", 413);
    return { buffer, mime: type, extension: FORMATS[type] };
};

export const listenToStudent = async (body, transcribe = transcribeAudio) => {
    const recording = readRecording(body);
    const picked = cleanLanguage(body.language);
    const heard = await transcribe(recording.buffer, { ...recording, language: picked === ENGLISH ? null : picked });
    if (!heard.text) throw bad("I couldn't hear any words. Please try again a little closer to the mic.", 422);
    return { text: heard.text.slice(0, 2000), language: Object.hasOwn(LANGUAGES, String(heard.language)) ? heard.language : picked };
};

export const speakToStudent = async (body, synthesize = synthesizeSpeech) => {
    const language = cleanLanguage(body.language);
    const text = speakable(String(body.text || "").slice(0, 8000));
    if (!text) throw bad("There is nothing to read aloud.");
    const key = crypto.createHash("sha256").update(`${language}\n${text}`).digest("hex");
    if (cache.has(key)) return { audios: cache.get(key), mime: "audio/mpeg" };
    const parts = splitText(text, SPEECH_LIMIT).map((part) => part.trim()).filter(Boolean).slice(0, MAX_SPEECH_PARTS);
    const audios = await Promise.all(parts.map((part) => synthesize(part, language)));
    cache.set(key, audios);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
    return { audios, mime: "audio/mpeg" };
};
