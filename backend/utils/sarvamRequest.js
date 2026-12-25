export const sarvamApiUrl = () => (process.env.SARVAM_PRODUCT_API_BASE || "https://api.sarvam.ai").replace(/\/+$/, "");
export const submissionRejected = (error) => [400, 401, 402, 403, 413, 422, 429].includes(error.upstreamStatus);

export async function sarvamRequest(path, init = {}, {
    baseUrl = sarvamApiUrl(), fetchImpl = fetch, timeout = 30000, bearer = false, rawResponse = false
} = {}) {
    const key = process.env.SARVAM_API_KEY?.trim();
    const headers = new Headers(init.headers);
    const unavailable = (status = null) => Object.assign(new Error("This Sarvam feature is unavailable. Try again later."), {
        statusCode: 503,
        upstreamStatus: status
    });
    if (!key) throw unavailable();
    if (bearer) headers.set("Authorization", `Bearer ${key}`);
    else headers.set("api-subscription-key", key);
    let response;
    try {
        response = await fetchImpl(`${baseUrl}${path}`, {
            ...init, headers, redirect: "error", signal: AbortSignal.timeout(timeout)
        });
    } catch {
        throw unavailable();
    }
    if (!response.ok) throw unavailable(response.status);
    if (rawResponse) return response;
    return response.json().catch(() => { throw unavailable(response.status); });
}
