import { JWT_CONFIG } from "./auth.config.js";

const PLACEHOLDER = /^(secret|changeme|change[_-]?me|your[_-]?(jwt[_-]?)?secret|jwt[_-]?secret|password|test|example|default|xxx+|1234)/i;

const missing = ["DATABASE_URL", "JWT_SECRET"].filter((name) => !process.env[name]);
if (missing.length) {
    console.error(`FATAL: missing required environment variables: ${missing.join(", ")}`);
    process.exit(1);
}

const secret = process.env.JWT_SECRET;
const problem = secret.length < JWT_CONFIG.MIN_SECRET_LENGTH ? `is shorter than ${JWT_CONFIG.MIN_SECRET_LENGTH} characters`
    : PLACEHOLDER.test(secret) ? "looks like a placeholder"
        : new Set(secret).size < 10 ? "has too few different characters" : null;
if (problem) {
    console.error(`${process.env.NODE_ENV === "production" ? "FATAL" : "WARNING"}: JWT_SECRET ${problem}`);
    if (process.env.NODE_ENV === "production") process.exit(1);
}
