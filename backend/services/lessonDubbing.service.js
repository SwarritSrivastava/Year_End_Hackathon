import pool from "../config/db.js";
import { ENGLISH } from "../utils/languages.util.js";
import { sarvamRequest, submissionRejected } from "../utils/sarvamRequest.js";
import { synthesizeSpeechWav } from "../utils/sarvam.util.js";

export const DUB_TOPIC = "MOD_001_01";
export const DUB_LANGUAGES = ["hi-IN", "ta-IN"];
const FORMATS = ["audio", "srt"];
const ROOT = "/dubbing/jobs";
const reject = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const queryPool = (...args) => pool.query(...args);
const jobPath = (id) => `${ROOT}/${encodeURIComponent(id)}`;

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

export async function startLessonDub(bytes, query = queryPool, call = sarvamRequest, upload = uploadAudio) {
    const { rows: [reserved] } = await query(
        `INSERT INTO lesson_dubs (topic_id) VALUES ($1)
         ON CONFLICT (topic_id) DO UPDATE SET status = 'submitting', created_at = now()
         WHERE lesson_dubs.status = 'submit_failed' AND lesson_dubs.provider_job_id IS NULL AND NOT lesson_dubs.published
         RETURNING topic_id`, [DUB_TOPIC]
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
        if (!providerId) throw reject("Content Studio did not return a job ID.", 503);
        await query("UPDATE lesson_dubs SET provider_job_id = $2 WHERE topic_id = $1", [DUB_TOPIC, providerId]);
        if (!httpsUrl(result?.data?.upload_url)) throw reject("Content Studio could not start an upload.", 503);
        await upload(result.data.upload_url, bytes);
        await call(`${jobPath(providerId)}/start`, { method: "POST" });
    } catch (error) {
        const status = !providerId && submissionRejected(error) ? "submit_failed" : "unknown";
        await query("UPDATE lesson_dubs SET status = $2 WHERE topic_id = $1", [DUB_TOPIC, status]);
        if (status === "submit_failed") throw reject("Content Studio did not accept the job. You can retry.", 503);
        throw reject("The dub could not be confirmed. Check its status before retrying.", 503);
    }
    await query("UPDATE lesson_dubs SET status = 'processing' WHERE topic_id = $1", [DUB_TOPIC]);
    return { status: "processing", published: false };
}

export const LESSON_INTRO_TEXT =
    "Abstraction means using something without knowing how it works inside. You can call a function like deposit, and it handles the details for you.";

export async function generateLessonIntroAudio(synthesize = synthesizeSpeechWav) {
    return validateLessonAudio(await synthesize(LESSON_INTRO_TEXT, ENGLISH));
}

export async function startGeneratedLessonDub(synthesize = synthesizeSpeechWav) {
    return startLessonDub(await generateLessonIntroAudio(synthesize));
}

const getJob = async (query = queryPool) => (await query(
    "SELECT provider_job_id, status, published, created_at FROM lesson_dubs WHERE topic_id = $1", [DUB_TOPIC]
)).rows[0];

const cacheLookup = (load, milliseconds) => {
    let entry;
    return (id) => {
        if (entry?.id === id && Date.now() < entry.expiresAt) return entry.result;
        const current = { id, expiresAt: Infinity };
        current.result = load(id).finally(() => { current.expiresAt = Date.now() + milliseconds; });
        entry = current;
        return current.result;
    };
};

const exportLinks = cacheLookup(async (id) =>
    dubbingExports(await sarvamRequest(`${jobPath(id)}/export-status?limit=10`)), 15_000);
const liveStatus = cacheLookup(async (id) => (await sarvamRequest(`${jobPath(id)}/live-status`)).data?.status, 5_000);
const audioLanguages = (exports) => DUB_LANGUAGES.filter((language) =>
    exports[`${language}:audio`] && exports[`${language}:srt`]);

export async function ensureLessonDubCanStart() {
    const job = await getJob();
    if (job && (job.status !== "submit_failed" || job.provider_job_id || job.published)) {
        throw reject("This lesson already has a dubbing job. Check its status first.", 409);
    }
}

export async function resumeLessonDub(query = queryPool, call = sarvamRequest) {
    const { rows: [job] } = await query(
        `UPDATE lesson_dubs SET status = 'resuming', created_at = now()
         WHERE topic_id = $1 AND provider_job_id IS NOT NULL AND NOT published AND
           (status = 'unknown' OR (status IN ('submitting', 'resuming') AND created_at < now() - interval '2 minutes'))
         RETURNING provider_job_id`, [DUB_TOPIC]
    );
    if (!job) throw reject("There is no dub to resume. Check its status first.", 409);
    const path = jobPath(job.provider_job_id);
    try {
        const { data } = await call(`${path}/live-status`);
        if (!data?.status) throw reject("Content Studio did not return a job status.", 503);
        if (data.status === "not_started") await call(`${path}/start`, { method: "POST" });
    } catch {
        await query("UPDATE lesson_dubs SET status = 'unknown' WHERE topic_id = $1", [DUB_TOPIC]);
        throw reject("The existing dub could not be resumed. Check that the audio was uploaded in Content Studio.", 503);
    }
    await query("UPDATE lesson_dubs SET status = 'processing' WHERE topic_id = $1", [DUB_TOPIC]);
    return { status: "processing", published: false };
}

export async function lessonDubStatus() {
    if (!dubbingEnabled()) return { enabled: false, status: "unavailable", published: false, languages: [] };
    const job = await getJob();
    if (!job) return { enabled: true, status: "not_started", published: false, languages: [] };
    const waiting = ["submitting", "resuming"].includes(job.status) &&
        Date.now() - new Date(job.created_at).getTime() < 120_000;
    if (!job.provider_job_id) {
        const status = waiting ? "submitting" : job.status === "submit_failed" ? "submit_failed" : "unknown";
        return { enabled: true, status, published: false, languages: [] };
    }
    const status = await liveStatus(job.provider_job_id);
    const done = status === "completed" || status === "partial_failure";
    const languages = done ? audioLanguages(await exportLinks(job.provider_job_id)) : [];
    const displayStatus = languages.length ? "ready" : status === "not_started"
        ? waiting ? "submitting" : job.status === "processing" ? "processing" : "resume_available"
        : status ?? "unknown";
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
