const BASE_URL = (process.env.LITELLM_URL || "http://litellm:4000").replace(/\/+$/, "");
const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS) || 60000;
const REASONING_EFFORT = (process.env.LLM_REASONING_EFFORT || "low").trim();
const REASONING_ON = Boolean(REASONING_EFFORT) && REASONING_EFFORT !== "none";
const REASONING_HEADROOM = 1500;
const MAX_COMPLETION_TOKENS = 4096;

export const completionBudget = (answerTokens, reasoning = REASONING_ON) =>
    Math.min(MAX_COMPLETION_TOKENS, answerTokens + (reasoning ? REASONING_HEADROOM : 0));

export const CHAT_MODEL_ALIAS = "buddy-chat";
export const EMBEDDING_MODEL_ALIAS = "buddy-embed";
export const EMBEDDING_DIMENSIONS = 768;
export const EMBEDDING_VERSION = process.env.SARVAM_EMBEDDING_MODEL || "embeddinggemma-2";

const EMBEDDING_PREFIX = {
    document: "title: none | text: ",
    query: "task: search result | query: "
};

export const embeddingInput = (texts, kind = "document") =>
    (Array.isArray(texts) ? texts : [texts]).map((text) => `${EMBEDDING_PREFIX[kind]}${text}`);

const unavailable = (detail, upstreamStatus = null) => {
    const error = new Error("The learning buddy is unavailable right now. Please try again in a minute.");
    error.statusCode = 503;
    error.upstreamStatus = upstreamStatus;
    error.fallback = "manual";
    error.detail = detail;
    return error;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const callProxy = async (path, body) => {
    let lastDetail = "";
    let lastStatus = null;

    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            const response = await fetch(`${BASE_URL}${path}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${process.env.LITELLM_MASTER_KEY || ""}`
                },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(TIMEOUT_MS)
            });

            if (response.ok) {
                return await response.json();
            }

            lastStatus = response.status;
            lastDetail = `proxy returned ${response.status}: ${(await response.text()).slice(0, 300)}`;

            if (response.status !== 429 && response.status < 500) {
                break;
            }
        } catch (error) {
            lastStatus = null;
            lastDetail = error.name === "TimeoutError" ? `timeout after ${TIMEOUT_MS} ms` : error.message;
        }

        if (attempt === 1) {
            await sleep(1500);
        }
    }

    console.error(`LLM call ${path} failed: ${lastDetail}`);
    throw unavailable(lastDetail, lastStatus);
};

export const isRateLimited = (error) => error?.upstreamStatus === 429 || /\b429\b|rate.?limit|quota/i.test(error?.detail || "");

let logCall = null;
export const setLlmCallLogger = (fn) => { logCall = fn; };
const log = (entry) => {
    try {
        Promise.resolve(logCall?.(entry)).catch(() => {});
    } catch {  }
};

const responseFormat = (json, schema) => {
    if (schema) return { response_format: { type: "json_schema", json_schema: { name: "reply", strict: true, schema } } };
    return json ? { response_format: { type: "json_object" } } : {};
};

export const generateChatResponse = async (messages, { maxTokens = 4096, json = false, schema = null, temperature = null, think = true, purpose = "chat", studentId = null } = {}) => {
    if (!Array.isArray(messages) || !messages.some((m) => m.role === "user")) {
        throw new Error("At least one user message is required");
    }

    const reasoning = REASONING_ON && think && !schema;
    const started = Date.now();
    let data;
    try {
        data = await callProxy("/v1/chat/completions", {
            model: CHAT_MODEL_ALIAS,
            messages: messages.map(({ role, content }) => ({ role, content })),
            max_tokens: completionBudget(maxTokens, reasoning),
            ...(responseFormat(json, schema)),
            ...(temperature === null ? {} : { temperature }),
            reasoning_effort: reasoning ? REASONING_EFFORT : "none"
        });
    } catch (error) {
        log({ purpose, studentId, ok: false, latencyMs: Date.now() - started, error: String(error.detail || error.message).slice(0, 300) });
        throw error;
    }

    const choice = data?.choices?.[0];
    const text = choice?.message?.content;
    const usage = data?.usage || {};
    log({ purpose, studentId, ok: Boolean(text), latencyMs: Date.now() - started, model: data?.model || null,
        promptTokens: usage.prompt_tokens ?? null, completionTokens: usage.completion_tokens ?? null,
        error: text ? null : `empty completion (finish_reason ${choice?.finish_reason ?? "unknown"})` });

    if (!text) {
        const detail = `empty completion (finish_reason ${choice?.finish_reason ?? "unknown"})`;
        console.error(`LLM call /v1/chat/completions failed: ${detail}`);
        throw unavailable(detail);
    }

    return text;
};

export const embedTexts = async (texts, kind = "document") => {
    const input = embeddingInput(texts, kind);

    const data = await callProxy("/v1/embeddings", {
        model: EMBEDDING_MODEL_ALIAS,
        input
    });

    return data.data.map((item) => item.embedding);
};
