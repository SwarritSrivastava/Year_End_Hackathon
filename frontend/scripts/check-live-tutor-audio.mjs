import assert from "node:assert/strict";
import { test } from "node:test";
import { cancelableTutorAudio } from "../lib/live-tutor-audio.ts";

test("canceling while the mic is opening also releases the track that arrives later", async () => {
  let grant;
  let recording = false;
  const raw = {
    async start() {
      await new Promise((resolve) => { grant = resolve; });
      recording = true;
    },
    async stop() { recording = false; },
    async output() {},
    interrupt() {},
  };
  const audio = cancelableTutorAudio(raw);
  const pending = audio.start(async () => {});
  await audio.stop();
  grant();
  await pending;
  assert.equal(recording, false);
});

test("the SDK cannot open the mic after the session has already closed", async () => {
  const audio = cancelableTutorAudio({
    async start() { assert.fail("closed audio was opened"); },
    async stop() {},
    async output() {},
    interrupt() {},
  });
  await audio.stop();
  await audio.start(async () => {});
});

test("a startup failure after a late mic grant still releases the track", async () => {
  let grant;
  let recording = false;
  const raw = {
    async start() {
      await new Promise((resolve) => { grant = resolve; });
      recording = true;
      throw new Error("Audio context was closed");
    },
    async stop() { recording = false; },
    async output() {},
    interrupt() {},
  };
  const audio = cancelableTutorAudio(raw);
  const pending = audio.start(async () => {});
  await audio.stop();
  grant();
  await pending;
  assert.equal(recording, false);
});
