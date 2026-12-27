import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "./doctor.mjs";

const NAME = "manabi-weekly-review";
const ROOT = "https://chat.sarvamclaw.sarvam.ai";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env");
const env = { ...(existsSync(envPath) ? parseEnv(readFileSync(envPath, "utf8")) : {}), ...process.env };
const key = env.SARVAM_API_KEY?.trim();
if (!key) {
    console.error("Set SARVAM_API_KEY in .env first.");
    process.exit(1);
}

const call = async (path, body, method = body ? "POST" : "GET") => {
    const response = await fetch(`${ROOT}${path}`, {
        method,
        headers: { Authorization: `Bearer ${key}`, "X-Panja-Origin": "managed_agents", "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(30000)
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`Sarvam returned ${response.status}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
};

const definition = readFileSync(join(root, "agents/weekly-review-managed-agent.md"), "utf8");
const instructions = definition.slice(definition.indexOf("## Input"), definition.indexOf("## Deploy it")).trim();

const settings = {
    version: 1,
    model: "sarvam-105b",
    reasoning: "none",
    temperature: 0.2,
    max_output_tokens: 1500,
    limits: { max_turns: 1 },
    require_end_user: true,
    builtin_tools: {
        web_search: false, sandbox: false, code_mode: false, todo: false,
        schedules: false, clarify: false, subagents: false
    }
};

try {
    const { data } = await call("/v2/agents");
    let agent = data.find((item) => item.name === NAME);
    if (agent) {
        await call(`/v1/agents/${agent.id}/instructions`, { data: instructions }, "PUT");
        await call(`/v1/agents/${agent.id}/settings`, settings, "PATCH");
        console.log("Updated the existing weekly review agent.");
    } else {
        agent = await call("/v2/agents", { name: NAME, instructions, settings });
        console.log("Created the weekly review agent.");
    }
    await call(`/v2/agents/${agent.id}/versions`, { note: "Weekly review" });
    await call(`/v2/agents/${agent.id}/deploy`, {});
    console.log(`Add this line to .env and restart the backend:\nSARVAM_WEEKLY_REVIEW_AGENT_ID=${agent.id}`);
} catch (error) {
    console.error(error.message);
    process.exit(1);
}
