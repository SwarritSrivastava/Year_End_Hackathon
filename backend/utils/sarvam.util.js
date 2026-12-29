import { LANGUAGES } from "./languages.util.js";

const BASE_URL = (process.env.SARVAM_SPEECH_API_BASE || "https://api.sarvam.ai").replace(/\/+$/, "");
const TIMEOUT_MS = 30000;

const failed = (what, status, detail) => {
    console.error(`Sarvam ${what} failed: ${detail}`);
    const error = new Error(`${what} is unavailable right now. You can still type and read in English.`);
    error.statusCode = 503;
    error.upstreamStatus = status;
    return error;
};

const safeDetail = (status, body) => {
    try {
        const parsed = JSON.parse(body);
        const code = parsed?.error?.code || parsed?.code;
        if (typeof code === "string" && /^[a-z0-9_.\-]{1,60}$/i.test(code)) return `HTTP ${status} (${code})`;
    } catch {}
    return `HTTP ${status}`;
};

const callSarvam = async (what, path, init, fetchImpl) => {
    const key = (process.env.SARVAM_API_KEY || "").trim();
    if (!key) throw failed(what, null, "SARVAM_API_KEY is not set");
    let status = null;
    let detail = "";
    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            const response = await fetchImpl(`${BASE_URL}${path}`, {
                method: "POST",
                ...init,
                headers: { ...init.headers, "api-subscription-key": key },
                signal: AbortSignal.timeout(TIMEOUT_MS)
            });
            if (response.ok) return await response.json();
            status = response.status;
            detail = safeDetail(status, await response.text());
            if (status !== 429 && status < 500) break;
        } catch (error) {
            status = null;
            detail = error.message;
        }
        if (attempt === 1) await new Promise((resolve) => setTimeout(resolve, 800));
    }
    throw failed(what, status, detail);
};

const postJson = (what, path, body, fetchImpl) =>
    callSarvam(what, path, { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, fetchImpl);

export const translateChunk = async (input, source, target, fetchImpl = fetch) => {
    const data = await postJson("Translation", "/translate", {
        model: target === "en-IN" ? "sarvam-translate:v1" : "mayura:v1", input, source_language_code: source, target_language_code: target
    }, fetchImpl);
    const text = String(data.translated_text || "").trim();
    if (!text) throw failed("Translation", null, "empty translation");
    return text;
};

export const transcribeAudio = async (buffer, { mime, extension, language = null }, fetchImpl = fetch) => {
    const form = new FormData();
    form.append("file", new Blob([buffer], { type: mime }), `question.${extension}`);
    form.append("model", "saaras:v4");
    form.append("mode", "transcribe");
    if (language) form.append("language_code", language);
    const data = await callSarvam("Voice input", "/speech-to-text", { body: form }, fetchImpl);
    return { text: String(data.transcript || "").trim(), language: data.language_code || language };
};

const synthesize = async (text, language, codec, fetchImpl) => {
    const data = await postJson("Voice output", "/text-to-speech", {
        model: "bulbul:v4-flash", text, language_code: language,
        speaker: LANGUAGES[language].speaker, output_audio_codec: codec
    }, fetchImpl);
    if (!data.audios?.[0]) throw failed("Voice output", null, "no audio returned");
    return data.audios[0];
};

export const synthesizeSpeech = (text, language, fetchImpl = fetch) => synthesize(text, language, "mp3", fetchImpl);
export const synthesizeSpeechWav = (text, language, fetchImpl = fetch) => synthesize(text, language, "wav", fetchImpl);
