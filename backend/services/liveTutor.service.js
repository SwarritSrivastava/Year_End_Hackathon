const RUNTIME = "https://apps.sarvam.ai/api/app-runtime";
const unavailable = () => Object.assign(new Error("Live tutor is unavailable. You can still use Ask Manabi."), { statusCode: 503 });

export function liveTutorConfig() {
    const { SARVAM_VOICE_ORG_ID: org_id, SARVAM_VOICE_WORKSPACE_ID: workspace_id,
        SARVAM_VOICE_APP_ID: app_id, SARVAM_VOICE_APP_VERSION, SARVAM_VOICE_API_KEY: key } = process.env;
    const version = Number(SARVAM_VOICE_APP_VERSION);
    if (process.env.SARVAM_LIVE_TUTOR_ENABLED !== "1" || !key ||
        ![org_id, workspace_id, app_id].every((id) => /^[\w-]{1,100}$/.test(id || "")) ||
        !Number.isSafeInteger(version) || version < 1) return null;
    return { org_id, workspace_id, app_id, version, key };
}

export async function createTutorUrl(config, fetchImpl = fetch) {
    const { org_id, workspace_id, app_id, version, key } = config;
    const identifiers = [org_id, workspace_id, app_id].map(encodeURIComponent);
    const query = new URLSearchParams({ interaction_type: "call", version: String(version) });
    try {
        const response = await fetchImpl(`${RUNTIME}/orgs/${identifiers[0]}/workspaces/${identifiers[1]}/apps/${identifiers[2]}/url?${query}`, {
            headers: { "X-API-Key": key },
            redirect: "error",
            signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) throw unavailable();
        const { url, reference_id } = await response.json();
        if (typeof url !== "string" || new URL(url).protocol !== "wss:" || typeof reference_id !== "string" || !reference_id) {
            throw unavailable();
        }
        return { url, reference_id };
    } catch {
        throw unavailable();
    }
}
