import test from "node:test";
import assert from "node:assert/strict";
import { gradeResponse, hasTerm, isBlank, normText, parseNumber, renderFields } from "../utils/answerGrading.js";
import { withLlmPoints } from "../utils/openAnswerLLM.js";
import { questions as items, renderQuestion } from "../services/content.service.js";

const open = items.filter((q) => !["mcq", "two_tier"].includes(q.format));

const reference = (q) => {
    switch (q.format) {
        case "numeric": return { response: String(q.numeric.value) };
        case "multi_select": return { response: q.answer };
        case "ordering": return { response: q.answer };
        case "fill_blank": return { response: q.blanks.map((b) => (b.numeric ? String(b.numeric.value) : b.accept[0])) };
        case "short_answer": return { response: q.model_answer };
        default: return { choice: q.answer, reason_choice: q.reason_answer ?? null };
    }
};

test("the bank has every new format", () => {
    const fmts = new Set(items.map((q) => q.format));
    for (const f of ["numeric", "multi_select", "ordering", "fill_blank", "short_answer"]) assert.ok(fmts.has(f), f);
    assert.ok(open.length >= 50, `only ${open.length} non-MCQ items`);
});

test("the reference answer of every item is graded right", () => {
    for (const q of items) {
        const g = gradeResponse(q, reference(q));
        assert.equal(g.correct, true, `${q.item_id} (${q.format})`);
        assert.equal(g.misconception, null, q.item_id);
    }
});

test("no answer is never right", () => {
    for (const q of items) {
        const body = q.format === "mcq" || q.format === "two_tier" ? { choice: null } : { response: null };
        assert.equal(isBlank(q, body), true, q.item_id);
        assert.equal(gradeResponse(q, body).correct, false, q.item_id);
    }
});

test("typical wrong numbers name their misconception", () => {
    for (const q of items.filter((x) => x.format === "numeric")) {
        for (const w of q.numeric_wrong) {
            const g = gradeResponse(q, { response: String(w.value) });
            assert.equal(g.correct, false, q.item_id);
            assert.equal(g.misconception, w.misconception === "careless" ? null : w.misconception, `${q.item_id} ${w.value}`);
        }
    }
});

test("numbers are read the way students type them", () => {
    assert.equal(parseNumber("1,200"), 1200);
    assert.equal(parseNumber("1.2e-3"), 0.0012);
    assert.ok(Math.abs(parseNumber("1.2 × 10^-3") - 0.0012) < 1e-12);
    assert.equal(parseNumber("−4.5"), -4.5);
    assert.equal(parseNumber("11.5 min"), 11.5);
    assert.ok(Math.abs(parseNumber("1/6") - 1 / 6) < 1e-12);
    assert.ok(Math.abs(parseNumber("16.7%") - 0.167) < 1e-12);
    assert.equal(parseNumber("about five"), null);
    const dice = items.find((q) => q.item_id === "Q_PS_F4");
    assert.equal(gradeResponse(dice, { response: "1/6" }).correct, true);
    assert.equal(gradeResponse(dice, { response: "0.167" }).correct, true);
    assert.equal(gradeResponse(dice, { response: "16.7%" }).correct, true);
    assert.equal(gradeResponse(dice, { response: "3/21" }).misconception, "M-PS-SAMPLESPACE");
});

test("multi-select needs exactly the keys; a picked distractor names its misconception", () => {
    const q = items.find((x) => x.item_id === "Q_ML_F3");
    const keys = q.answer;
    const trap = q.options.findIndex((o) => o.misconception === "M-ML-COMPLEX");
    assert.equal(gradeResponse(q, { response: keys.slice(0, -1) }).correct, false);
    const g = gradeResponse(q, { response: [...keys, trap] });
    assert.equal(g.correct, false);
    assert.equal(g.misconception, "M-ML-COMPLEX");
    assert.ok(g.score > 0 && g.score < 1);
});

test("ordering: a broken rule names its misconception, partial order gets partial credit", () => {
    const q = items.find((x) => x.item_id === "Q_ML_F2");
    const rule = q.order_rules[0];
    const order = [...q.answer];
    const a = order.indexOf(rule.first);
    const b = order.indexOf(rule.then);
    [order[a], order[b]] = [order[b], order[a]];
    const g = gradeResponse(q, { response: order });
    assert.equal(g.correct, false);
    assert.equal(g.misconception, "M-ML-LEAKAGE");
    assert.ok(g.score > 0 && g.score < 1);
    assert.equal(gradeResponse(q, { response: [0, 0, 1, 2] }).correct, false);
});

test("fill-in: case and spaces don't matter, each blank is graded", () => {
    const q = items.find((x) => x.item_id === "Q_DSA_D6");
    assert.equal(gradeResponse(q, { response: ["Fewest", " FIFO  queue "] }).correct, true);
    const g = gradeResponse(q, { response: ["fewest", "stack"] });
    assert.equal(g.correct, false);
    assert.deepEqual(g.blanks, [true, false]);
    const n = items.find((x) => x.item_id === "Q_LA_D5");
    assert.equal(gradeResponse(n, { response: ["3", "7.0"] }).correct, true);
});

test("explanations: keyword rubric, negation, stated misconceptions, too short", () => {
    const q = items.find((x) => x.item_id === "Q_PY_F5");
    assert.equal(gradeResponse(q, { response: "same list" }).correct, false);
    const ok = gradeResponse(q, { response: "Both variables are aliases of one list, so appending modifies it in place for a as well." });
    assert.equal(ok.correct, true);
    assert.equal(ok.rubric.filter(Boolean).length >= 2, true);
    const wrong = gradeResponse(q, { response: "b is a copy of a, so append changes the same list in place somehow" });
    assert.equal(wrong.correct, false);
    assert.equal(wrong.misconception, "M-PY-ALIAS");
    assert.equal(hasTerm(normText("it does not increase"), "increas"), false);
    assert.equal(hasTerm(normText("it increases"), "increas"), true);
    assert.equal(hasTerm(normText("about 95 percent"), "=9"), false);
    assert.equal(hasTerm(normText("about 9 percent"), "=9"), true);
    const ml = items.find((x) => x.item_id === "Q_ML_FX2");
    assert.equal(gradeResponse(ml, { response: "This is not overfitting since both errors are close; it underfits, so add more features." }).correct, true);
});

test("the LLM can only add points in practice, never clear a stated misconception", () => {
    const q = items.find((x) => x.item_id === "Q_PY_F5");
    const g = gradeResponse(q, { response: "The list gets changed because of how python stores things in memory." });
    assert.equal(g.correct, false);
    assert.equal(withLlmPoints(q, g, [true, true, false]).correct, true);
    const bad = gradeResponse(q, { response: "b is a copy of a so this is weird and should not happen" });
    assert.equal(withLlmPoints(q, bad, [true, true, true]).correct, false);
});

test("rendered questions never carry keys, tolerances, accepted texts or rubric keywords", () => {
    const forbidden = ["answer", "reason_answer", "numeric", "numeric_wrong", "blanks_ok", "accept", "rubric", "keywords",
        "misconception_keywords", "model_answer", "answer_text", "order_rules", "blank_wrong", "correct", "feedback", "explanation"];
    for (const q of items) {
        const r = renderQuestion(q);
        const walk = (o) => {
            if (Array.isArray(o)) return o.forEach(walk);
            if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) {
                assert.ok(!forbidden.includes(k), `${q.item_id} leaks ${k}`);
                walk(v);
            }
        };
        walk(r);
        if (q.format === "ordering") assert.deepEqual(r.steps, q.steps.map((s) => s.text));
        if (q.format === "short_answer") assert.ok(r.max_chars > 0 && !JSON.stringify(r).includes(q.model_answer.slice(0, 30)));
        if (q.format === "multi_select") assert.equal(r.options.length, q.options.length);
        assert.deepEqual(Object.keys(renderFields(q)).filter((k) => forbidden.includes(k)), []);
    }
});
