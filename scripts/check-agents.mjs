import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "./doctor.mjs";
import { integrationStatus } from "../backend/services/integrations.service.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env");
const env = existsSync(envPath) ? parseEnv(readFileSync(envPath, "utf8")) : {};
const status = integrationStatus({ ...process.env, ...env });
let missing = 0;

for (const [id, spec] of [
    ["voice-agents", "agents/live-tutor-samvaad.md"],
    ["managed-agents", "agents/weekly-review-managed-agent.md"],
]) {
    const item = status.items.find((i) => i.id === id);
    if (item.status === "ready") {
        console.log(`✓ ${item.name} is configured. Definition: ${spec}`);
    } else {
        missing += 1;
        console.log(`✗ ${item.name} is not configured yet.`);
        console.log(`  Definition to deploy: ${spec}`);
        console.log(`  ${item.hint}`);
    }
}
process.exit(missing ? 1 : 0);
