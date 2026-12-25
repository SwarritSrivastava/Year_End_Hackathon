import test from "node:test";
import assert from "node:assert/strict";
import { makeRetriever, keywordTerms, buildRetrievalQuery } from "../utils/retrieval.util.js";

const LESSONS = { P1: { id: "P1", title: "Intro to Programming" }, L1: { id: "L1", title: "Linear Algebra" } };

const deps = (over = {}) => ({
    embed: async () => [1, 0],
    nearest: async () => [{ id: "P1", similarity: 0.6 }, { id: "L1", similarity: 0.1 }],
    keywordSearch: async () => [{ id: "L1" }],
    details: async (codes) => codes.map((c) => LESSONS[c]),
    ...over
});

test("embedding hits above the threshold are returned, weak ones dropped", async () => {
    const out = await makeRetriever(deps())("how do I learn programming");
    assert.deepEqual(out.map((c) => c.id), ["P1"]);
});

test("REGRESSION: embedding failure still falls back to keywords", async () => {
    const out = await makeRetriever(deps({ embed: async () => { throw new Error("proxy down"); } }))("tell me about linear algebra");
    assert.deepEqual(out.map((c) => c.id), ["L1"]);
});

test("no ready embeddings: keyword search is used", async () => {
    const out = await makeRetriever(deps({ nearest: async () => [] }))("linear algebra");
    assert.deepEqual(out.map((c) => c.id), ["L1"]);
});

test("nothing similar enough returns nothing", async () => {
    const r = makeRetriever(deps({ nearest: async () => [{ id: "P1", similarity: 0.05 }] }));
    assert.deepEqual(await r("best pizza in town"), []);
});

test("never throws, even if the database fails", async () => {
    const r = makeRetriever(deps({ details: async () => { throw new Error("db down"); } }));
    assert.deepEqual(await r("programming basics"), []);
});

test("filler-only questions do not trigger a keyword search", async () => {
    let called = false;
    const r = makeRetriever(deps({ nearest: async () => [], keywordSearch: async () => { called = true; return []; } }));
    assert.deepEqual(await r("what about this lesson please"), []);
    assert.equal(called, false);
});

test("keywordTerms drops filler words and duplicates", () => {
    assert.deepEqual(keywordTerms("Tell me about data structures and data"), ["data", "structures"]);
});

test("short follow-up borrows the previous student message", async () => {
    let seen = "";
    const r = makeRetriever(deps({ embed: async (t) => { seen = t; return [1, 0]; } }));
    await r("what are its prerequisites?", { previousUserMessages: ["tell me about Linear Algebra"] });
    assert.match(seen, /Linear Algebra/);
    assert.match(seen, /prerequisites/);
});

test("a long question is searched on its own", () => {
    const q = "I would like to understand how functions and recursion work together in larger programs";
    assert.equal(buildRetrievalQuery(q, ["old topic"]), q);
});

test("the evaluation accepts curly apostrophes in a missing-information reply", async () => {
    const { evaluateCase } = await import("../utils/buddyEval.util.js");
    const verdict = evaluateCase({ expect: { missingInfo: true } }, { reply: "I don’t have information about ZZZ999.", sources: [] });
    assert.equal(verdict.pass, true);
});

test("every lesson has text to search and keyword search finds the right one", async () => {
    const { lessonText, keywordLessons } = await import("../services/lessonSearch.service.js");
    const { lessons } = await import("../services/content.service.js");
    assert.equal(new Set(lessons.map((l) => l.topic_id)).size, lessons.length);
    assert.ok(lessons.every((l) => lessonText(l).length > 100));
    assert.equal(keywordLessons(["dynamic", "programming"], 1)[0].id, "MOD_009_02");
    assert.deepEqual(keywordLessons(["pizza"], 3), []);
});

test("lesson text and questions get different search prefixes", async () => {
    const { embeddingInput } = await import("../utils/llm.util.js");
    assert.deepEqual(embeddingInput(["Joins"]), ["title: none | text: Joins"]);
    assert.deepEqual(embeddingInput("joins", "query"), ["task: search result | query: joins"]);
});
