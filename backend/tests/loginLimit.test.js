import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { failedLoginLimits } from "../middleware/sarvamLimits.middleware.js";

const serve = async (t) => {
    const app = express();
    app.set("trust proxy", 1);
    app.use(express.json());
    app.post("/login", failedLoginLimits(3, 6), (req, res) => res.status(req.body.password === "right" ? 200 : 401).json({}));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    t.after(() => server.close());
    return async (email, password, ip = "203.0.113.1") => (await fetch(`http://127.0.0.1:${server.address().port}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
        body: JSON.stringify({ email, password })
    })).status;
};

test("repeated wrong passwords block one account from one address", async (t) => {
    const login = await serve(t);
    for (let i = 0; i < 3; i++) assert.equal(await login("a@example.com", "wrong"), 401);
    assert.equal(await login(" A@example.com ", "right"), 429);
    assert.equal(await login("b@example.com", "right"), 200);
    assert.equal(await login("a@example.com", "right", "203.0.113.2"), 200);
});

test("wrong passwords across many accounts block the address", async (t) => {
    const login = await serve(t);
    for (let i = 0; i < 6; i++) assert.equal(await login(`user${i}@example.com`, "wrong"), 401);
    assert.equal(await login("other@example.com", "right"), 429);
});

test("successful sign-ins do not count towards the limit", async (t) => {
    const login = await serve(t);
    for (let i = 0; i < 10; i++) assert.equal(await login("a@example.com", "right"), 200);
});
