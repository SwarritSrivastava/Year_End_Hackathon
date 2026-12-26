import assert from "node:assert/strict";
import test from "node:test";
import { integrationStatus } from "../services/integrations.service.js";

const byId = (status) => Object.fromEntries(status.items.map((i) => [i.id, i]));

test("lists all eleven Sarvam products with a click-path", () => {
    const status = integrationStatus({ SARVAM_API_KEY: "k" });
    assert.equal(status.items.length, 11);
    assert.equal(status.total, 11);
    for (const item of status.items) {
        assert.ok(item.name && item.purpose && item.where, item.id);
        assert.ok(["ready", "setup"].includes(item.status), item.id);
    }
});

test("core tutoring is ready with only an API key; optional flows wait for their flags", () => {
    const items = byId(integrationStatus({ SARVAM_API_KEY: "k" }));
    for (const id of ["sarvam-105b", "token-factory", "saaras", "bulbul", "mayura"]) {
        assert.equal(items[id].status, "ready", id);
    }
    for (const id of ["prism", "dictate", "document-ai", "content-studio", "voice-agents", "managed-agents"]) {
        assert.equal(items[id].status, "setup", id);
        assert.match(items[id].hint, /SARVAM_[A-Z_]+/, id);
    }
});

test("without a key everything needs setup and counts add up", () => {
    const status = integrationStatus({});
    assert.ok(status.items.every((i) => i.status === "setup"));
    assert.equal(status.ready, 0);
});

test("agent flows are ready only with an enabled flag and complete config", () => {
    const items = byId(integrationStatus({
        SARVAM_API_KEY: "k",
        SARVAM_WEEKLY_REVIEW_ENABLED: "1",
        SARVAM_WEEKLY_REVIEW_AGENT_ID: "agent-1",
        SARVAM_LIVE_TUTOR_ENABLED: "1",
        SARVAM_VOICE_API_KEY: "vk",
        SARVAM_VOICE_ORG_ID: "org1",
        SARVAM_VOICE_WORKSPACE_ID: "ws1",
        SARVAM_VOICE_APP_ID: "app1",
        SARVAM_VOICE_APP_VERSION: "1",
    }));
    assert.equal(items["managed-agents"].status, "ready");
    assert.equal(items["voice-agents"].status, "ready");
});

test("content studio is ready only when a dub is published", () => {
    const env = { SARVAM_API_KEY: "k", SARVAM_DUBBING_ENABLED: "1" };
    assert.equal(byId(integrationStatus(env))["content-studio"].status, "setup");
    assert.equal(byId(integrationStatus(env, { dubPublished: true }))["content-studio"].status, "ready");
});

test("status output never contains secret values", () => {
    const status = integrationStatus({
        SARVAM_API_KEY: "super-secret-key",
        SARVAM_VOICE_API_KEY: "voice-secret",
        SARVAM_WEEKLY_REVIEW_AGENT_ID: "agent-secret-id",
    });
    const text = JSON.stringify(status);
    assert.ok(!text.includes("super-secret-key"));
    assert.ok(!text.includes("voice-secret"));
    assert.ok(!text.includes("agent-secret-id"));
});
