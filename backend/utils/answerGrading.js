export const MAX_TEXT = 800;

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

export const parseNumber = (raw) => {
    if (isNum(raw)) return raw;
    if (typeof raw !== "string") return null;
    let s = raw.trim().toLowerCase().replace(/[−‒–—]/g, "-").replace(/\s+/g, "");
    s = s.replace(/,(?=\d{3}(\D|$))/g, "");
    s = s.replace(/(?:×|\*|x)10\^?\(?([-+]?\d+)\)?/, "e$1");
    const frac = s.match(/^([-+]?\d+\.?\d*)\/(\d+\.?\d*)$/);
    if (frac) {
        const v = Number(frac[1]) / Number(frac[2]);
        return Number.isFinite(v) ? v : null;
    }
    const m = s.match(/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/);
    if (!m) return null;
    const v = Number(m[0]);
    if (!Number.isFinite(v)) return null;
    return s.slice(m[0].length) === "%" ? v / 100 : v;
};

export const withinTol = (v, spec) => {
    if (!isNum(v)) return false;
    const tol = Math.max(spec.abs_tol || 0, (spec.rel_tol || 0) * Math.abs(spec.value), 1e-12);
    return Math.abs(v - spec.value) <= tol + 1e-12;
};

export const normText = (s) =>
    String(s ?? "")
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[’']/g, "")
        .replace(/[−–—]/g, "-")
        .replace(/[^\p{L}\p{N}.\- ]+/gu, " ")
        .replace(/\s+/g, " ")
        .trim();

const NEGATORS = new Set(["not", "no", "never", "without", "cannot", "cant", "isnt", "doesnt", "dont", "wont", "arent",
    "neither", "nor", "nothing", "none", "hardly", "wasnt", "werent", "shouldnt", "wouldnt", "didnt"]);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const hasTerm = (text, term) => {
    const whole = String(term).startsWith("=");
    const t = normText(whole ? String(term).slice(1) : term);
    if (!t) return false;
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(t)}${whole ? "(?![\\p{L}\\p{N}])" : ""}`, "gu");
    let m;
    while ((m = re.exec(text)) !== null) {
        const before = text.slice(0, m.index + m[1].length).trim().split(" ").slice(-3);
        if (!before.some((w) => NEGATORS.has(w))) return true;
        re.lastIndex = m.index + 1;
    }
    return false;
};

export const altMatches = (text, alt) => alt.split("+").every((part) => hasTerm(text, part.trim()));
export const anyAlt = (text, alts) => (alts || []).some((alt) => altMatches(text, alt));

const fb = (q, wrongFeedback) => wrongFeedback || q.explanation || "";

const gradeChoice = (q, { choice, reason_choice }) => {
    const c = choice === null || choice === undefined || choice === "" ? null : Number(choice);
    const opt = c === null || !Number.isInteger(c) ? null : q.options[c] ?? null;
    const answerOk = !!opt && c === q.answer;
    const r = reason_choice === null || reason_choice === undefined || reason_choice === "" ? null : Number(reason_choice);
    const rOpt = q.reason_options && r !== null && Number.isInteger(r) ? q.reason_options[r] ?? null : null;
    const reasonOk = !q.reason_options || (!!rOpt && r === q.reason_answer);
    const wrong = !answerOk ? opt : !reasonOk ? rOpt : null;
    const mis = wrong && typeof wrong === "object" && wrong.misconception && wrong.misconception !== "careless" ? wrong.misconception : null;
    const correct = answerOk && reasonOk;
    return { correct, misconception: mis, score: correct ? 1 : 0,
        feedback: correct ? q.explanation : (wrong && typeof wrong === "object" ? wrong.feedback : q.explanation) };
};

const gradeNumeric = (q, { response }) => {
    const v = parseNumber(response);
    if (v === null) return { correct: false, misconception: null, score: 0, feedback: q.explanation };
    if (withinTol(v, q.numeric)) return { correct: true, misconception: null, score: 1, feedback: q.explanation };
    for (const w of q.numeric_wrong || []) {
        if (withinTol(v, { value: w.value, abs_tol: q.numeric.abs_tol, rel_tol: q.numeric.rel_tol })) {
            return { correct: false, misconception: w.misconception === "careless" ? null : w.misconception, score: 0, feedback: fb(q, w.feedback) };
        }
    }
    return { correct: false, misconception: null, score: 0, feedback: q.explanation };
};

const indexList = (response, n) => {
    if (!Array.isArray(response)) return null;
    const out = response.map(Number);
    if (out.some((i) => !Number.isInteger(i) || i < 0 || i >= n)) return null;
    return out;
};

const gradeMulti = (q, { response }) => {
    const picked = indexList(response, q.options.length);
    if (!picked) return { correct: false, misconception: null, score: 0, feedback: q.explanation };
    const set = [...new Set(picked)].sort((a, b) => a - b);
    const keys = q.options.map((o, i) => (o.correct ? i : -1)).filter((i) => i >= 0);
    const hits = set.filter((i) => q.options[i].correct).length;
    const falsePicks = set.filter((i) => !q.options[i].correct);
    const correct = falsePicks.length === 0 && hits === keys.length;
    const wrongOpt = falsePicks.map((i) => q.options[i]).find((o) => o.misconception && o.misconception !== "careless");
    const score = Math.max(0, (hits - falsePicks.length) / keys.length);
    return { correct, misconception: correct ? null : wrongOpt?.misconception ?? null, score: Math.round(score * 1000) / 1000,
        feedback: correct ? q.explanation : fb(q, wrongOpt?.feedback) };
};

const gradeOrdering = (q, { response }) => {
    const n = q.steps.length;
    const order = indexList(response, n);
    if (!order || new Set(order).size !== n || order.length !== n) {
        return { correct: false, misconception: null, score: 0, feedback: q.explanation };
    }
    const pos = new Map(order.map((s, i) => [s, i]));
    const correct = order.every((s, i) => s === q.answer[i]);
    let ok = 0;
    let pairs = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        pairs++;
        if (pos.get(q.answer[i]) < pos.get(q.answer[j])) ok++;
    }
    const broken = correct ? null : (q.order_rules || []).find((r) => pos.get(r.first) > pos.get(r.then));
    return { correct, misconception: broken && broken.misconception !== "careless" ? broken.misconception : null,
        score: Math.round((ok / pairs) * 1000) / 1000, feedback: correct ? q.explanation : fb(q, broken?.feedback) };
};

const blankOk = (spec, ans) => {
    if (spec.numeric) return withinTol(parseNumber(ans), spec.numeric);
    const a = normText(ans);
    return !!a && (spec.accept || []).some((x) => normText(x) === a);
};

const gradeBlanks = (q, { response }) => {
    const answers = Array.isArray(response) ? response.map((x) => String(x ?? "").slice(0, 200)) : [];
    const ok = q.blanks.map((spec, i) => blankOk(spec, answers[i] ?? ""));
    const correct = ok.every(Boolean);
    let wrong = null;
    if (!correct) {
        wrong = (q.blank_wrong || []).find((w) => !ok[w.blank] && normText(answers[w.blank] ?? "") === normText(w.text)) || null;
    }
    return { correct, misconception: wrong && wrong.misconception !== "careless" ? wrong.misconception : null,
        score: Math.round((ok.filter(Boolean).length / q.blanks.length) * 1000) / 1000,
        feedback: correct ? q.explanation : fb(q, wrong?.feedback), blanks: ok };
};

export const gradeShortKeywords = (q, text) => {
    const t = normText(String(text ?? "").slice(0, MAX_TEXT));
    const words = t ? t.split(" ").length : 0;
    const met = q.rubric.points.map((p) => words >= 4 && anyAlt(t, p.keywords));
    const nMet = met.filter(Boolean).length;
    const wrong = words >= 4 ? (q.misconception_keywords || []).find((m) => anyAlt(t, m.keywords)) || null : null;
    const correct = !wrong && nMet >= q.rubric.pass_at;
    return { correct, misconception: wrong && wrong.misconception !== "careless" ? wrong.misconception : null,
        score: Math.round((nMet / q.rubric.points.length) * 1000) / 1000,
        feedback: correct ? q.explanation : fb(q, wrong?.feedback), rubric: met, graded_by: "keywords",
        open_to_review: !wrong && words >= 4 };
};

export const gradeResponse = (q, body = {}) => {
    switch (q.format) {
        case "numeric": return gradeNumeric(q, body);
        case "multi_select": return gradeMulti(q, body);
        case "ordering": return gradeOrdering(q, body);
        case "fill_blank": return gradeBlanks(q, body);
        case "short_answer": return gradeShortKeywords(q, body.response);
        default: return gradeChoice(q, body);
    }
};

export const isBlank = (q, body = {}) => {
    if (!q.format || q.format === "mcq" || q.format === "two_tier") return body.choice === null || body.choice === undefined;
    const r = body.response;
    if (r === null || r === undefined) return true;
    if (Array.isArray(r)) return q.format === "fill_blank" ? r.every((x) => !String(x ?? "").trim()) : r.length === 0;
    return !String(r).trim();
};

export const renderFields = (q) => {
    switch (q.format) {
        case "numeric": return { unit: q.numeric.unit || null };
        case "multi_select": return {};
        case "ordering": return { steps: q.steps.map((s) => s.text) };
        case "fill_blank": return { blanks: q.blanks.map((b) => ({ kind: b.numeric ? "number" : "text" })) };
        case "short_answer": return { max_chars: MAX_TEXT, rubric_points: q.rubric.points.length,
            min_words: 4, rubric_hint: q.rubric_hint || null };
        default: return {};
    }
};

export const revealFields = (q, g) => ({
    answer_text: q.answer_text,
    ...(q.format === "short_answer" ? { rubric: q.rubric.points.map((p, i) => ({ text: p.text, met: !!g.rubric?.[i] })),
        graded_by: g.graded_by || "keywords" } : {}),
    ...(q.format === "fill_blank" ? { blanks_ok: g.blanks } : {}),
    ...(q.format === "multi_select" ? { answer_set: q.options.map((o, i) => (o.correct ? i : -1)).filter((i) => i >= 0) } : {}),
    ...(q.format === "ordering" ? { answer_order: q.answer } : {})
});
