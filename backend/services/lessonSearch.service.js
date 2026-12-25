import crypto from "node:crypto";
import pool from "../config/db.js";
import { embedTexts, isRateLimited, EMBEDDING_VERSION } from "../utils/llm.util.js";
import { makeRetriever } from "../utils/retrieval.util.js";
import { lessons } from "./content.service.js";

export const MIN_SIMILARITY = 0.69;
const BATCH = 32;
const RATE_LIMIT_WAITS_MS = [20000, 40000, 60000, 60000, 60000];

export const lessonText = (l) => `${l.title}. Skill: ${l.skill_name}. ${l.objective} ${l.explanation}`;
export const hashText = (text) => crypto.createHash("sha256").update(text).digest("hex");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const embedBatch = async (texts, patient) => {
    for (let wait = 0; ; wait++) {
        try {
            return await embedTexts(texts);
        } catch (error) {
            if (!patient || !isRateLimited(error) || wait >= RATE_LIMIT_WAITS_MS.length) throw error;
            await sleep(RATE_LIMIT_WAITS_MS[wait]);
        }
    }
};

export const embedMissing = async ({ force = false, patient = false } = {}) => {
    await pool.query("DELETE FROM lesson_embeddings WHERE NOT (topic_id = ANY($1))", [lessons.map((l) => l.topic_id)]);
    const have = new Map((await pool.query("SELECT topic_id, model, text_hash FROM lesson_embeddings")).rows.map((r) => [r.topic_id, r]));
    const todo = lessons.map((l) => ({ id: l.topic_id, text: lessonText(l), hash: hashText(lessonText(l)) }))
        .filter((l) => force || have.get(l.id)?.model !== EMBEDDING_VERSION || have.get(l.id)?.text_hash !== l.hash);
    let built = 0;
    try {
        for (let i = 0; i < todo.length; i += BATCH) {
            const batch = todo.slice(i, i + BATCH);
            const vectors = await embedBatch(batch.map((l) => l.text), patient);
            for (const [j, l] of batch.entries()) {
                await pool.query(
                    `INSERT INTO lesson_embeddings (topic_id, vector, model, text_hash) VALUES ($1, $2, $3, $4)
                     ON CONFLICT (topic_id) DO UPDATE SET vector = EXCLUDED.vector, model = EXCLUDED.model,
                         text_hash = EXCLUDED.text_hash, updated_at = now()`, [l.id, vectors[j], EMBEDDING_VERSION, l.hash]);
                built++;
            }
        }
    } catch (error) {
        return { needed: todo.length, built, error: error.detail || error.message };
    }
    return { needed: todo.length, built, error: null };
};

export const embeddingStats = async () => ({
    ready: (await pool.query("SELECT count(*)::int AS n FROM lesson_embeddings WHERE model = $1", [EMBEDDING_VERSION])).rows[0].n,
    total: lessons.length,
    model: EMBEDDING_VERSION
});

const cosine = (a, b) => {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
    return na && nb ? dot / Math.sqrt(na * nb) : 0;
};

export const nearestLessons = async (vector, k) =>
    (await pool.query("SELECT topic_id AS id, vector FROM lesson_embeddings WHERE model = $1", [EMBEDDING_VERSION])).rows
        .map((r) => ({ id: r.id, similarity: cosine(vector, r.vector) }))
        .sort((a, b) => b.similarity - a.similarity).slice(0, k);

const words = (text) => new Set(String(text).toLowerCase().match(/[a-z]{4,}/g) || []);

export const keywordLessons = (terms, k) => lessons
    .map((l) => {
        const title = words(l.title), rest = words(`${l.skill_name} ${l.objective} ${l.explanation}`);
        return { id: l.topic_id, score: terms.reduce((s, t) => s + (title.has(t) ? 3 : 0) + (rest.has(t) ? 1 : 0), 0) };
    })
    .filter((x) => x.score > 1).sort((a, b) => b.score - a.score).slice(0, k);

const retrieve = makeRetriever({
    embed: async (text) => (await embedTexts([text], "query"))[0],
    nearest: nearestLessons,
    keywordSearch: keywordLessons,
    details: (ids) => lessons.filter((l) => ids.includes(l.topic_id)).map((l) => ({ ...l, id: l.topic_id })),
    warn: (message) => console.warn(message)
});

export const findLessons = (question, options = {}) => retrieve(question, { k: 3, minSimilarity: MIN_SIMILARITY, ...options });
