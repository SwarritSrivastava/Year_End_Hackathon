import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { integrationStatus } from "../backend/services/integrations.service.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function parseEnv(text) {
    const env = {};
    for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
        if (!m) continue;
        env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
    return env;
}

async function main() {
    let problems = 0;
    const envPath = join(root, ".env");
    if (!existsSync(envPath)) {
        console.log("✗ .env is missing. Create it with: cp .env.example .env");
        problems += 1;
    }
    const env = existsSync(envPath) ? parseEnv(readFileSync(envPath, "utf8")) : {};
    if (!env.SARVAM_API_KEY?.trim()) {
        console.log("✗ SARVAM_API_KEY is not set in .env (get one at https://dashboard.sarvam.ai).");
        problems += 1;
    } else {
        console.log("✓ SARVAM_API_KEY is set.");
    }

    try {
        execFileSync("docker", ["compose", "config", "--quiet"], { cwd: root, timeout: 20000, stdio: "ignore" });
        console.log("✓ docker compose configuration is valid.");
    } catch {
        console.log("• Docker/Compose not available or config invalid — skipped (needed to run the app).");
    }

    const status = integrationStatus(env);
    console.log(`\nSarvam integrations: ${status.ready} of ${status.total} ready.`);
    for (const item of status.items) {
        console.log(`  ${item.status === "ready" ? "✓" : "•"} ${item.name}${item.status === "ready" ? "" : ` — ${item.hint}`}`);
    }

    const port = env.FRONTEND_PORT || "3000";
    try {
        const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(2500) });
        console.log(res.ok ? `\n✓ App is responding on http://localhost:${port}` : `\n• App answered ${res.status} on port ${port}.`);
    } catch {
        console.log(`\n• App is not responding on port ${port} yet (start it with ./scripts/quickstart.sh).`);
    }
    process.exit(problems ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    main().catch((e) => { console.error(e.message); process.exit(1); });
}
