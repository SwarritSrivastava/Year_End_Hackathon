const on = (env, name) => env[name] === "1";
const has = (env, name) => Boolean(env[name]?.trim());
const idOk = (v) => /^[\w-]{1,100}$/.test(v || "");

export function integrationStatus(env = process.env, { dubPublished = false } = {}) {
    const key = has(env, "SARVAM_API_KEY");
    const core = (id, name, purpose, where) => ({
        id, name, purpose, where,
        status: key ? "ready" : "setup",
        hint: key ? undefined : "Set SARVAM_API_KEY in .env.",
    });
    const optional = (id, name, purpose, where, ready, hint) => ({
        id, name, purpose, where,
        status: ready ? "ready" : "setup",
        hint: ready ? undefined : hint,
    });
    const voiceReady = on(env, "SARVAM_LIVE_TUTOR_ENABLED") && has(env, "SARVAM_VOICE_API_KEY")
        && [env.SARVAM_VOICE_ORG_ID, env.SARVAM_VOICE_WORKSPACE_ID, env.SARVAM_VOICE_APP_ID].every(idOk)
        && Number.isSafeInteger(Number(env.SARVAM_VOICE_APP_VERSION))
        && Number(env.SARVAM_VOICE_APP_VERSION) >= 1;

    const items = [
        core("sarvam-105b", "Sarvam 105B", "Ask Manabi answers and plan-change proposals", "Ask Manabi (bottom bar)"),
        core("token-factory", "Token Factory", "Gemma 4 self-study questions; EmbeddingGemma 2 lesson search", "Open a lesson → Generate review questions"),
        core("saaras", "Saaras", "Speech to text for voice questions", "Ask Manabi → record a question"),
        core("bulbul", "Bulbul", "Spoken replies and note playback", "Ask Manabi → Listen on an answer"),
        core("mayura", "Mayura / Translate", "Tutoring in Hindi, Tamil and 8 more Indian languages", "Ask Manabi → language picker"),
        optional("prism", "Sarvam Prism", "Feedback on your written explanation (never changes the grade)", "Practice → Feedback on my explanation",
            on(env, "SARVAM_PRISM_ENABLED") && key, "Set SARVAM_PRISM_ENABLED=1 (and SARVAM_API_KEY)."),
        optional("dictate", "Dictate", "Dictate study notes by speaking", "Today → Study notes → Record a study note",
            on(env, "SARVAM_DICTATE_ENABLED") && key, "Set SARVAM_DICTATE_ENABLED=1 (and SARVAM_API_KEY)."),
        optional("document-ai", "Document AI", "Import a short study PDF as a note", "Today → Study notes → Import PDF",
            on(env, "SARVAM_DOCUMENT_AI_ENABLED") && key, "Set SARVAM_DOCUMENT_AI_ENABLED=1 (and SARVAM_API_KEY)."),
        optional("voice-agents", "Voice Agents", "Live spoken tutor session (max 3 minutes)", "Ask Manabi → Start live tutor",
            voiceReady,
            "Deploy agents/live-tutor-samvaad.md, then set SARVAM_LIVE_TUTOR_ENABLED=1, SARVAM_VOICE_API_KEY, SARVAM_VOICE_ORG_ID, SARVAM_VOICE_WORKSPACE_ID, SARVAM_VOICE_APP_ID and SARVAM_VOICE_APP_VERSION."),
        optional("content-studio", "Content Studio", "Dubbed lesson audio and captions in Hindi and Tamil", "Abstraction lesson → Listen",
            on(env, "SARVAM_DUBBING_ENABLED") && key && dubPublished,
            "Set SARVAM_DUBBING_ENABLED=1, SARVAM_API_KEY and ADMIN_PASSWORD, then generate or upload a clip in Admin → Recordings and Publish it."),
        optional("managed-agents", "Managed Agents", "Weekly review draft (read-only; never changes your plan)", "Plan → Week → Draft my weekly review",
            on(env, "SARVAM_WEEKLY_REVIEW_ENABLED") && key && has(env, "SARVAM_WEEKLY_REVIEW_AGENT_ID"),
            "Deploy agents/weekly-review-managed-agent.md, then set SARVAM_WEEKLY_REVIEW_ENABLED=1, SARVAM_API_KEY and SARVAM_WEEKLY_REVIEW_AGENT_ID."),
    ];
    return { ready: items.filter((i) => i.status === "ready").length, total: items.length, items };
}
