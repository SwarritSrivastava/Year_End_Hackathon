import assert from "node:assert/strict";
import test from "node:test";
import { createTutorUrl } from "../services/liveTutor.service.js";

const config = { org_id: "org", workspace_id: "workspace", app_id: "tutor", version: 2, key: "server-key" };

test("session signing is limited to the configured call deployment and strips unrelated fields", async () => {
    const result = await createTutorUrl(config, async (url, init) => {
        assert.equal(url, "https://apps.sarvam.ai/api/app-runtime/orgs/org/workspaces/workspace/apps/tutor/url?interaction_type=call&version=2");
        assert.equal(new Headers(init.headers).get("X-API-Key"), "server-key");
        assert.equal(init.redirect, "error");
        return Response.json({ url: "wss://apps.sarvam.ai/session?signature=signed", reference_id: "ref", key: "secret" });
    });
    assert.deepEqual(result, { url: "wss://apps.sarvam.ai/session?signature=signed", reference_id: "ref" });
});

test("an invalid provider session URL cannot start a tutor session", async () => {
    await assert.rejects(() => createTutorUrl(config, async () =>
        Response.json({ url: "http://apps.sarvam.ai/session", reference_id: "ref" })), { statusCode: 503 });
});
