import assert from "node:assert/strict";
import test from "node:test";
import http from "node:http";
import express from "express";
import { demoLoginLimit } from "../middleware/sarvamLimits.middleware.js";
import * as demos from "../services/student.service.js";

test("opening a sample twice creates a different student with the same seeded starting profile", async () => {
    const accounts = new Map();
    const query = async (_sql, [id, name, profile, extras]) => {
        accounts.set(id, { profile: JSON.parse(profile), extras: JSON.parse(extras) });
        return { rows: [{ id, full_name: name, role: "student" }] };
    };
    const first = await demos.createDemoStudent("demo_software", query);
    accounts.get(first.id).profile.constraints.hours_per_week = 1;
    const second = await demos.createDemoStudent("demo_software", query);
    assert.notEqual(first.id, second.id);
    assert.equal(second.full_name, "Kavya Iyer");
    assert.equal(accounts.get(second.id).profile.goal_id, "software_developer");
    assert.equal(accounts.get(second.id).profile.constraints.hours_per_week, 8);
    assert.equal(accounts.get(second.id).profile.student_id, second.id);
    assert.match(accounts.get(second.id).extras.plan_start, /^\d{4}-\d{2}-\d{2}$/);
});

test("an unknown sample is rejected before allocating an account", async () => {
    await assert.rejects(demos.createDemoStudent("unknown", () => assert.fail("unexpected database access")), { statusCode: 404 });
});

test("cleanup retains the database account when the skill engine cannot remove its plan", async () => {
    const deleted = [];
    const query = async (_sql, params) => params
        ? (deleted.push(params[0]), { rows: [] })
        : { rows: [{ id: "expired-one" }, { id: "expired-two" }] };
    await demos.cleanExpiredDemoStudents(query, async (path, { method }) => {
        assert.equal(method, "DELETE");
        if (path === "/plans/expired-one") throw new Error("engine unavailable");
        return { ok: true };
    });
    assert.deepEqual(deleted, ["expired-two"]);
});

test("anonymous sample creation has a short shared budget behind a frontend proxy", async () => {
    const app = express();
    app.get("/", demoLoginLimit, (_req, res) => res.json({ ok: true }));
    const server = http.createServer(app).listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/`);
        assert.equal(response.status, 200);
        assert.match(response.headers.get("ratelimit-policy"), /\bw=60\b/);
    } finally {
        server.closeAllConnections();
        server.close();
    }
});
