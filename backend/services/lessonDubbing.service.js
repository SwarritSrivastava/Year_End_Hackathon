import pool from "../config/db.js";
import { sarvamRequest } from "../utils/sarvamRequest.js";

export const DUB_TOPIC = "MOD_001_01";
export const DUB_LANGUAGES = ["hi-IN", "ta-IN"];
const FORMATS = ["audio", "srt"];
const ROOT = "/dubbing/jobs";
const reject = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const queryPool = (...args) => pool.query(...args);

export const dubbingEnabled = () =>
    process.env.SARVAM_DUBBING_ENABLED === "1" && Boolean(process.env.SARVAM_API_KEY?.trim());

const httpsUrl = (value) => {
    try {
        const parsed = new URL(value);
        return parsed.protocol === "https:" && !parsed.username && !parsed.password;
    } catch {
        return false;
    }
};

export function validateLessonAudio(input) {
    const invalid = () => reject("Choose a mono 16-bit PCM WAV, 1–20 seconds long and under 1 MB.", 400);
    if (typeof input !== "string" || input.length > 1_333_336 || !/^[A-Za-z0-9+/]+={0,2}$/.test(input)) throw invalid();
    const bytes = Buffer.from(input, "base64");
    if (bytes.length < 44 || bytes.length > 1_000_000 || bytes.toString("ascii", 0, 4) !== "RIFF" ||
        bytes.toString("ascii", 8, 12) !== "WAVE") throw invalid();
    let rate = 0;
    let payload = 0;
    for (let offset = 12; offset + 8 <= bytes.length;) {
        const tag = bytes.toString("ascii", offset, offset + 4);
        const length = bytes.readUInt32LE(offset + 4);
        const start = offset + 8;
        if (start + length > bytes.length) throw invalid();
        if (tag === "fmt ") {
            if (rate || length < 16 || bytes.readUInt16LE(start) !== 1 ||
                bytes.readUInt16LE(start + 2) !== 1 || bytes.readUInt16LE(start + 14) !== 16) throw invalid();
            rate = bytes.readUInt32LE(start + 4);
        }
        if (tag === "data") payload += length;
        offset = start + length + (length % 2);
    }
    if (rate < 8000 || rate > 48000 || payload < rate * 2 || payload > rate * 40) throw invalid();
    return bytes;
}

export function dubbingExports(response) {
    const exports = Array.isArray(response?.data?.exports) ? response.data.exports : [];
    return Object.fromEntries(exports.filter((item) =>
        DUB_LANGUAGES.includes(item?.target_language) && FORMATS.includes(item.export_type) &&
        item.status === "completed" && !item.is_stale && httpsUrl(item.download_url)
    ).map((item) => [`${item.target_language}:${item.export_type}`, item.download_url]));
}

async function uploadAudio(url, bytes) {
    const response = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "audio/wav", "x-ms-blob-type": "BlockBlob" },
        body: bytes,
        redirect: "error",
        signal: AbortSignal.timeout(25000)
    });
    if (!response.ok) throw reject("Content Studio could not receive the recording.", 503);
}

export async function startLessonDub(input, query = queryPool, call = sarvamRequest, upload = uploadAudio) {
    const bytes = validateLessonAudio(input);
    const { rows: [reserved] } = await query(
        "INSERT INTO lesson_dubs (topic_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING topic_id", [DUB_TOPIC]
    );
    if (!reserved) throw reject("This lesson already has a dubbing job. Check its status first.", 409);
    let providerId = null;
    try {
        const result = await call(ROOT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                src_lang: "en-IN", target_langs: DUB_LANGUAGES, export_options: FORMATS,
                voice_cloning: false, voice_id: "ishita", num_speakers: 1, editor_flow: false,
                job_name: "Manabi micro-lesson"
            })
        });
        if (typeof result?.data?.job_id === "string" && result.data.job_id) providerId = result.data.job_id;
        if (!providerId || !httpsUrl(result?.data?.upload_url)) throw reject("Content Studio could not start an upload.", 503);
        await query("UPDATE lesson_dubs SET provider_job_id = $2 WHERE topic_id = $1", [DUB_TOPIC, providerId]);
        await upload(result.data.upload_url, bytes);
        await call(`${ROOT}/${encodeURIComponent(providerId)}/start`, { method: "POST" });
    } catch {
        await query("UPDATE lesson_dubs SET status = 'unknown' WHERE topic_id = $1", [DUB_TOPIC]);
        throw reject("The dub could not be confirmed. Check its status before retrying.", 503);
    }
    await query("UPDATE lesson_dubs SET status = 'processing' WHERE topic_id = $1", [DUB_TOPIC]);
    return { status: "processing", published: false };
}

const getJob = async () => (await queryPool(
    "SELECT provider_job_id, status, published, created_at FROM lesson_dubs WHERE topic_id = $1", [DUB_TOPIC]
)).rows[0];

const exportLinks = async (id) => dubbingExports(await sarvamRequest(`${ROOT}/${encodeURIComponent(id)}/export-status?limit=10`));
const audioLanguages = (exports) => DUB_LANGUAGES.filter((language) =>
    exports[`${language}:audio`] && exports[`${language}:srt`]);

export async function lessonDubStatus() {
    if (!dubbingEnabled()) return { enabled: false, status: "unavailable", published: false, languages: [] };
    const job = await getJob();
    if (!job) return { enabled: true, status: "not_started", published: false, languages: [] };
    if (!job.provider_job_id) {
        const waiting = job.status === "submitting" && Date.now() - new Date(job.created_at).getTime() < 120000;
        return { enabled: true, status: waiting ? "submitting" : "unknown", published: false, languages: [] };
    }
    const { data } = await sarvamRequest(`${ROOT}/${encodeURIComponent(job.provider_job_id)}/live-status`);
    const status = data?.status;
    const done = status === "completed" || status === "partial_failure";
    const languages = done ? audioLanguages(await exportLinks(job.provider_job_id)) : [];
    const displayStatus = languages.length ? "ready" : status === "not_started" ? "unknown" : status ?? "unknown";
    return { enabled: true, status: displayStatus, published: job.published, languages };
}

export async function publishLessonDub() {
    const state = await lessonDubStatus();
    if (state.status !== "ready") throw reject("Wait for the recording and captions before publishing.", 409);
    await queryPool("UPDATE lesson_dubs SET published = true WHERE topic_id = $1", [DUB_TOPIC]);
    return { ...state, published: true };
}

export async function publishedLessonLanguages(topicId) {
    if (!dubbingEnabled() || topicId !== DUB_TOPIC) return [];
    const job = await getJob();
    return job?.published ? audioLanguages(await exportLinks(job.provider_job_id)) : [];
}

export async function lessonDubAsset({ topic, language, format, preview = false }) {
    if (!dubbingEnabled() || topic !== DUB_TOPIC || !DUB_LANGUAGES.includes(language) || !FORMATS.includes(format)) {
        throw reject("Recording not found.", 404);
    }
    const job = await getJob();
    if (!job?.provider_job_id || (!preview && !job.published)) throw reject("Recording not found.", 404);
    const exports = await exportLinks(job.provider_job_id);
    if (!audioLanguages(exports).includes(language)) throw reject("Recording not found.", 404);
    return exports[`${language}:${format}`];
}
