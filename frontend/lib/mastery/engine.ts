import * as irt from "./irt";
import type {
  BankItem,
  CheckDecision,
  Condition,
  DiagnosticReport,
  DiagState,
  EngineState,
  GoalSkill,
  KcState,
  MasteryEvent,
  NextCheck,
  NextDiagnostic,
  NextPractice,
  ReportSkill,
  ResponseRec,
  Signal,
  SkillMeta,
  SkillRun,
  SkillSummary,
} from "./types";

export const C = {
  DIAG_MAX_ITEMS: 18,
  DIAG_BUDGET_SEC: 900,
  MAX_DIAG_SKILLS: 6,
  SKILL_MIN_ITEMS: 2,
  SKILL_MAX_ITEMS: 5,
  STOP_HI: 0.85,
  ABOVE_CALL: 0.75,
  STOP_LO: 0.15,
  SE_STOP: 0.3,
  INFER_WEIGHT: 0.5,
  W_PROCTORED: 1,
  W_PRACTICE: 0,
  W_PRACTICE_HINT: 0,
  GUESS_FACTOR: 0.5,
  LAMBDA_DAYS: 90,
  SPEED_FAST: 0.5,
  SPEED_SLOW: 2,
  SPEED_MIN_SEC: 5,
  SPEED_FAST_W: 1.25,
  SPEED_SLOW_RIGHT_W: 0.7,
  SPEED_SLOW_WRONG_W: 1.15,
  ITEM_TIME_CAP: 300,
  MISC_PRIOR: [1, 3] as [number, number],
  MISC_ACTIVE: 0.5,
  BKT_SLIP: 0.1,
  BKT_LEARN: 0.15,
  BKT_MIN_GUESS: 0.05,
  READY_PL: 0.95,
  PRACTICE_COOLDOWN: 3,
  REVIEW_DAYS: [1, 3, 7, 21],
  CHECK_MIN: 6,
  CHECK_MAX: 12,
  M1_P: 0.85,
  ALMOST_P: 0.7,
  CERT_PRACTICE_N: 10,
  RETENTION_DAYS: [14, 60],
};
const CONF_VALUE: Record<string, number> = { sure: 1, unsure: 0.5, guess: 0 };

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
function sortBy<T>(xs: T[], key: (x: T) => (number | string)[]): T[] {
  return [...xs].sort((x, y) => {
    const a = key(x);
    const b = key(y);
    for (let i = 0; i < a.length; i++) {
      const u = a[i];
      const v = b[i];
      const d = typeof u === "number" && typeof v === "number" ? u - v : cmp(String(u), String(v));
      if (d !== 0) return d;
    }
    return 0;
  });
}
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const isoDate = (s: string | null | undefined) => {
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
};
const addDays = (t: number, d: number) => new Date(t + d * 86400000).toISOString().slice(0, 10);

export class Bank {
  skills: Record<string, SkillMeta>;
  items: Record<string, BankItem>;
  bySkill: Record<string, BankItem[]> = {};
  miscText: Record<string, string> = {};

  constructor(skills: SkillMeta[], items: BankItem[]) {
    this.skills = Object.fromEntries(skills.map((s) => [s.skill_id, s]));
    this.items = Object.fromEntries(items.map((i) => [i.item_id, i]));
    for (const i of sortBy(items, (x) => [x.item_id])) (this.bySkill[i.skill_id] ??= []).push(i);
    for (const s of skills) for (const m of s.misconceptions) this.miscText[m.id] = m.text;
  }

  pool(skillId: string, pool: string): BankItem[] {
    return (this.bySkill[skillId] ?? []).filter((i) => i.pool === pool);
  }

  kcName(skillId: string, kcId: string): string {
    return this.skills[skillId]?.kcs.find((k) => k.kc_id === kcId)?.name ?? kcId;
  }

  static itemMisconceptions(item: BankItem): string[] {
    if (item.misconception_ids) return [...item.misconception_ids].sort(cmp);
    const ids = [...item.options, ...(item.reason_options ?? [])]
      .filter((o) => !o.correct && o.misconception && o.misconception !== "careless")
      .map((o) => o.misconception as string);
    return [...new Set(ids)].sort(cmp);
  }
}

export function priorsFromProfile(profile: { self_declared_skills?: Record<string, number> }, skillIds: string[]) {
  const out: Record<string, irt.Prior> = {};
  const claims = profile.self_declared_skills ?? {};
  for (const sid of skillIds) {
    const src: irt.PriorSource[] = [];
    if (sid in claims) {
      const s = 1 + 4 * Number(claims[sid]);
      src.push({ kind: "self_rating", x: (s - 3) / 1.2, r: irt.SELF_RELIABILITY, label: "self-rating" });
    }
    out[sid] = irt.profilePrior(src);
  }
  return out;
}

export function newState(studentId: string, goal: GoalSkill[], priors: Record<string, irt.Prior>, bank: Bank): EngineState {
  const skills: Record<string, SkillRun> = {};
  for (const g of goal) {
    const sid = g.skill_id;
    const pr = priors[sid] ?? irt.profilePrior([]);
    skills[sid] = {
      skill_id: sid,
      name: g.name || bank.skills[sid]?.name || sid,
      required_level: g.required_level,
      bar: irt.barFor(g.required_level),
      weight: g.weight ?? g.required_level,
      covered: bank.pool(sid, "diagnostic").length > 0,
      prior: pr,
      post: irt.normalPrior(pr.mu0, pr.sigma0),
      responses: [],
      inferred: [],
      diag: { n: 0, stopped: false, stop_reason: null, state: null, last_kc: null, l3_correct: false },
      kc: null,
      ready_seq: null,
      misconceptions: {},
      checks: [],
      mastered: null,
      practice_started: false,
    };
  }
  return {
    student_id: studentId,
    order: goal.map((g) => g.skill_id),
    skills,
    prereq: Object.fromEntries(Object.keys(skills).map((sid) => [sid, [...(bank.skills[sid]?.prerequisites ?? [])]])),
    diagnostic: { session_id: null, status: "none", answered: 0, elapsed_sec: 0, stop_reason: null, skills: [] },
    active_check: null,
    calibration: { sum: 0, n: 0 },
    seq: 0,
    seen: [],
    now: null,
  };
}

export function replay(studentId: string, goal: GoalSkill[], priors: Record<string, irt.Prior>, bank: Bank, events: MasteryEvent[]): EngineState {
  const st = newState(studentId, goal, priors, bank);
  for (const ev of events) apply(st, bank, ev);
  return st;
}

export function apply(st: EngineState, bank: Bank, ev: MasteryEvent): EngineState {
  st.seq += 1;
  if (ev.at) st.now = ev.at;
  if (ev.type === "diagnostic_start") diagStart(st, ev);
  else if (ev.type === "diagnostic_end") diagFinish(st, ev.reason || "ended");
  else if (ev.type === "response") response(st, bank, ev);
  else if (ev.type === "check_start") st.active_check = { session_id: ev.session_id, skill_id: ev.skill_id, round: ev.round ?? 1, responses: [], start_seq: st.seq };
  else if (ev.type === "check_end") checkFinish(st, bank);
  else if (ev.type === "retire_items") for (const id of ev.item_ids) if (!st.seen.includes(id)) st.seen.push(id);
  return st;
}

const pAbove = (sk: SkillRun) => irt.probAbove(sk.post, sk.bar);
const prereqs = (st: EngineState, sid: string) => st.prereq[sid] ?? [];
const dependants = (st: EngineState, sid: string) => st.order.filter((o) => o !== sid && prereqs(st, o).includes(sid));

export type Speed = "fast" | "slow" | "normal";

export function speedOf(source: string, ev: { time_sec?: number; reopened?: boolean; confidence?: string | null }, expectedSec: number): Speed | null {
  const t = Number(ev.time_sec || 0);
  if (source === "practice" || t <= 0 || !expectedSec) return null;
  const r = t / expectedSec;
  if (r >= C.SPEED_SLOW) return "slow";
  if (r <= C.SPEED_FAST && t >= C.SPEED_MIN_SEC && !ev.reopened && ev.confidence !== "guess") return "fast";
  return "normal";
}

export function speedFactor(speed: Speed | null | undefined, correct: boolean) {
  if (speed === "fast") return correct ? C.SPEED_FAST_W : 1;
  if (speed === "slow") return correct ? C.SPEED_SLOW_RIGHT_W : C.SPEED_SLOW_WRONG_W;
  return 1;
}

function weightFor(source: string, ev: { hint?: boolean; correct: boolean; confidence?: string | null }) {
  let w = source === "practice" ? (ev.hint ? C.W_PRACTICE_HINT : C.W_PRACTICE) : C.W_PROCTORED;
  if (ev.correct && ev.confidence === "guess") w *= C.GUESS_FACTOR;
  return w;
}

function decay(st: EngineState, at: string | null | undefined) {
  const now = isoDate(st.now);
  const t = isoDate(at);
  if (now === null || t === null) return 1;
  const days = Math.max(0, (now - t) / 86400000);
  return Math.exp(-days / C.LAMBDA_DAYS);
}

const available = (st: EngineState, bank: Bank, sid: string, pool: string) => bank.pool(sid, pool).filter((i) => !st.seen.includes(i.item_id));

function diagStart(st: EngineState, ev: { session_id: string; at?: string }) {
  const covered = st.order.filter((sid) => st.skills[sid].covered).slice(0, C.MAX_DIAG_SKILLS);
  Object.assign(st.diagnostic, { session_id: ev.session_id, status: "active", answered: 0, elapsed_sec: 0, stop_reason: null, skills: covered, started_at: ev.at ?? null });
}

function diagFinish(st: EngineState, reason: string) {
  const d = st.diagnostic;
  if (d.status !== "active") return;
  d.status = "finished";
  d.stop_reason = reason;
  for (const sid of d.skills) {
    const dg = st.skills[sid].diag;
    if (!dg.stopped) {
      dg.stopped = true;
      dg.stop_reason = reason;
      dg.state = dg.n ? classify(pAbove(st.skills[sid]), dg.l3_correct) : "not_reached";
    }
  }
}

export function diagnosticNext(st: EngineState, bank: Bank, focus?: string | null): NextDiagnostic {
  const d = st.diagnostic;
  if (d.status !== "active") return { status: "stop", stop_reason: d.stop_reason || "not_started" };
  if (d.answered >= C.DIAG_MAX_ITEMS) return { status: "stop", stop_reason: "item_cap" };
  if (d.elapsed_sec >= C.DIAG_BUDGET_SEC) return { status: "stop", stop_reason: "time_budget" };
  let best: string | null = null;
  let bestPri = -1;
  for (const sid of d.skills) {
    const sk = st.skills[sid];
    if (sk.diag.stopped || !available(st, bank, sid, "diagnostic").length) continue;
    const p = pAbove(sk);
    const dep = d.skills.filter((o) => prereqs(st, o).includes(sid)).length;
    const pri = sk.weight * irt.entropy2(p) * (1 + 0.5 * dep);
    if (pri > bestPri + 1e-12) {
      best = sid;
      bestPri = pri;
    }
  }
  if (best === null) return { status: "stop", stop_reason: "all_skills_decided" };
  if (focus && d.skills.includes(focus) && !st.skills[focus].diag.stopped && available(st, bank, focus, "diagnostic").length) best = focus;
  const sk = st.skills[best];
  const items = available(st, bank, best, "diagnostic");
  const mu = irt.mean(sk.post);
  let item: BankItem;
  let codes: string[];
  if (sk.diag.n === 0) {
    item = sortBy(items, (i) => [Math.abs(i.irt.b - mu), i.item_id])[0];
    codes = ["first_item_near_prior"];
  } else {
    let cands = items;
    if (pAbove(sk) >= C.ABOVE_CALL && !sk.diag.l3_correct) {
      const hi = cands.filter((i) => i.level >= 3);
      cands = hi.length ? hi : cands;
      codes = ["needs_level3_before_above"];
    } else codes = ["most_informative"];
    const other = cands.filter((i) => i.kc_ids[0] !== sk.diag.last_kc);
    cands = other.length ? other : cands;
    item = seededPick(st, d.session_id ?? "", d.answered, cands, (mu + sk.bar) / 2);
  }
  return { status: "question", item_id: item.item_id, skill_id: best, reason_codes: codes, why: whyText(bank, item), priority: irt.roundTo(bestPri, 4) };
}

function seededPick(st: EngineState, sessionId: string, step: number, cands: BankItem[], mu: number): BankItem {
  const ranked = sortBy(cands, (i) => [-irt.roundTo(irt.fisher(mu, i.irt.a, i.irt.b, i.irt.c), 12), i.item_id]);
  const top = ranked.slice(0, 3);
  return top[irt.fnv1a(`${st.student_id}|${sessionId}|${step}`) % top.length];
}

export function whyText(bank: Bank, item: BankItem): string {
  const kc = bank.kcName(item.skill_id, item.kc_ids[0]);
  const sk = bank.skills[item.skill_id]?.name ?? item.skill_id;
  return `Checking ${kc.toLowerCase()}${item.transfer ? " in a goal setting" : ""} (${sk}, level: ${item.level_name})`;
}

function diagAfter(st: EngineState, bank: Bank, sid: string, item: BankItem, correct: boolean) {
  const d = st.diagnostic;
  const sk = st.skills[sid];
  const dg = sk.diag;
  dg.n += 1;
  dg.last_kc = item.kc_ids[0];
  if (correct && item.level >= 3) dg.l3_correct = true;
  d.answered += 1;
  if (dg.stopped) return;
  const p = pAbove(sk);
  const se = irt.sd(sk.post);
  const n = dg.n;
  let reason: string | null = null;
  if (n >= C.SKILL_MAX_ITEMS) reason = "item_cap";
  else if (n >= C.SKILL_MIN_ITEMS && p >= C.ABOVE_CALL && dg.l3_correct) reason = "confident_above";
  else if (n >= C.SKILL_MIN_ITEMS && p <= C.STOP_LO) reason = "confident_below";
  else if (n >= C.SKILL_MIN_ITEMS && se < C.SE_STOP) reason = "precise";
  else if (!available(st, bank, sid, "diagnostic").length) reason = "no_items";
  if (reason) stopSkill(st, sid, reason);
  if (d.answered >= C.DIAG_MAX_ITEMS) diagFinish(st, "item_cap");
  else if (d.elapsed_sec >= C.DIAG_BUDGET_SEC) diagFinish(st, "time_budget");
  else if (d.skills.every((s) => st.skills[s].diag.stopped || !available(st, bank, s, "diagnostic").length)) diagFinish(st, "all_skills_decided");
}

const classify = (p: number, l3Correct = true): DiagState => (p >= C.ABOVE_CALL && l3Correct ? "above_bar" : p <= C.STOP_LO ? "below_bar" : "uncertain");

function stopSkill(st: EngineState, sid: string, reason: string, inferredFrom?: string) {
  const sk = st.skills[sid];
  const dg = sk.diag;
  dg.stopped = true;
  dg.stop_reason = reason;
  const p = pAbove(sk);
  dg.state = inferredFrom ? (p >= C.STOP_HI ? "inferred_above" : "inferred_below") : classify(p, dg.l3_correct);
  if (inferredFrom) sk.inferred.push(inferredFrom);
  if (dg.state === "above_bar" || dg.state === "below_bar") inferFrom(st, sid);
}

function inferFrom(st: EngineState, sid: string) {
  const sk = st.skills[sid];
  const mu = irt.mean(sk.post);
  const sigma = irt.sd(sk.post);
  const above = sk.diag.state === "above_bar";
  for (const q of above ? prereqs(st, sid) : dependants(st, sid)) {
    if (!st.diagnostic.skills.includes(q)) continue;
    const qs = st.skills[q];
    const mq = irt.mean(qs.post);
    if ((above && mq < mu) || (!above && mq > mu)) {
      qs.post = irt.pseudoEvidence(qs.post, mu, sigma, C.INFER_WEIGHT);
      if (qs.diag.n === 0 && !qs.diag.stopped) {
        const pq = pAbove(qs);
        if (pq >= C.STOP_HI || pq <= C.STOP_LO) stopSkill(st, q, "inferred", sid);
      }
    }
  }
}

function response(st: EngineState, bank: Bank, ev: Extract<MasteryEvent, { type: "response" }>) {
  const item = bank.items[ev.item_id];
  if (!item || !(item.skill_id in st.skills)) return;
  const sid = item.skill_id;
  const sk = st.skills[sid];
  const src = ev.source;
  const correct = !!ev.correct;
  if ((src === "practice" || src === "test") && sk.kc === null) seedKcs(sk, bank);
  const speed = speedOf(src, ev, item.expected_time_sec || 0);
  const w = weightFor(src, ev) * speedFactor(speed, correct) * decay(st, ev.at);
  sk.post = irt.update(sk.post, item.irt.a, item.irt.b, item.irt.c, correct, w);
  const rec: ResponseRec = {
    item_id: item.item_id,
    source: src,
    session_id: ev.session_id ?? null,
    correct,
    hint: !!ev.hint,
    confidence: ev.confidence ?? null,
    misconception: ev.misconception ?? null,
    level: item.level,
    kc_ids: item.kc_ids,
    transfer: !!item.transfer,
    format: item.format ?? "mcq",
    seq: st.seq,
    at: ev.at ?? null,
    speed,
    time_sec: Number(ev.time_sec || 0),
    expected_sec: item.expected_time_sec || 0,
  };
  sk.responses.push(rec);
  if (!st.seen.includes(item.item_id)) st.seen.push(item.item_id);
  updateMisconceptions(sk, item, ev);
  if (ev.confidence && ev.confidence in CONF_VALUE) {
    st.calibration.sum += (CONF_VALUE[ev.confidence] - (correct ? 1 : 0)) ** 2;
    st.calibration.n += 1;
  }
  if (src === "diagnostic" && st.diagnostic.status === "active") {
    st.diagnostic.elapsed_sec += Math.min(Number(ev.time_sec || 0), C.ITEM_TIME_CAP);
    diagAfter(st, bank, sid, item, correct);
  } else if (src === "practice") {
    sk.practice_started = true;
    bkt(sk, item, correct, !!ev.hint, ev.at ?? null);
    const practisable = new Set(bank.pool(sid, "practice").flatMap((i) => i.kc_ids));
    if (sk.ready_seq === null && Object.entries(sk.kc!).every(([kid, k]) => !practisable.has(kid) || k.p >= C.READY_PL)) sk.ready_seq = st.seq;
  } else if (src === "test") {
    bkt(sk, item, correct, false, ev.at ?? null);
    const testable = new Set([...bank.pool(sid, "practice"), ...bank.pool(sid, "diagnostic")].flatMap((i) => i.kc_ids));
    if (sk.ready_seq === null && Object.entries(sk.kc!).every(([kid, k]) => !testable.has(kid) || k.p >= C.READY_PL)) sk.ready_seq = st.seq;
  } else if (src === "mastery" && st.active_check && st.active_check.skill_id === sid) {
    st.active_check.responses.push(sk.responses.length - 1);
  }
}

function updateMisconceptions(sk: SkillRun, item: BankItem, ev: { misconception?: string | null; confidence?: string | null }) {
  for (const m of Bank.itemMisconceptions(item)) {
    const ab = (sk.misconceptions[m] ??= [...C.MISC_PRIOR] as [number, number]);
    if (ev.misconception === m) ab[0] += ev.confidence === "sure" ? 2 : 1;
    else ab[1] += 1;
  }
}

export function activeMisconceptions(sk: SkillRun): string[] {
  const ratio = (m: string) => sk.misconceptions[m][0] / (sk.misconceptions[m][0] + sk.misconceptions[m][1]);
  return sortBy(
    Object.keys(sk.misconceptions).filter((m) => ratio(m) >= C.MISC_ACTIVE),
    (m) => [-ratio(m), m],
  );
}

function seedKcs(sk: SkillRun, bank: Bank) {
  const mu = irt.mean(sk.post);
  const sigma = Math.max(irt.sd(sk.post), 1e-6);
  const p0 = Math.min(0.99, Math.max(0.01, irt.phi((mu - sk.bar) / sigma)));
  sk.kc = Object.fromEntries(
    (bank.skills[sk.skill_id]?.kcs ?? []).map((k) => [k.kc_id, { p: p0, p0, n: 0, correct: 0, hist: [], wrong_streak: 0, learned_at: null } as KcState]),
  );
}

function bkt(sk: SkillRun, item: BankItem, correct: boolean, hint: boolean, at: string | null) {
  const g = Math.max(item.irt.c, C.BKT_MIN_GUESS);
  for (const kcId of item.kc_ids) {
    const k = sk.kc?.[kcId];
    if (!k) continue;
    const p = k.p;
    let post: number;
    if (correct) {
      post = (p * (1 - C.BKT_SLIP)) / (p * (1 - C.BKT_SLIP) + (1 - p) * g);
      if (hint) post = (p + post) / 2;
    } else post = (p * C.BKT_SLIP) / (p * C.BKT_SLIP + (1 - p) * (1 - g));
    k.p = Math.min(0.9999, Math.max(0.0001, post + (1 - post) * C.BKT_LEARN));
    k.n += 1;
    k.correct += correct ? 1 : 0;
    k.hist.push([item.level, correct, hint]);
    k.wrong_streak = correct ? 0 : k.wrong_streak + 1;
    if (k.p >= C.READY_PL && !k.learned_at) k.learned_at = at;
  }
}

export function kcView(st: EngineState, bank: Bank, sid: string): Record<string, KcState> {
  const sk = st.skills[sid];
  if (sk.kc === null) {
    const tmp = clone(sk);
    seedKcs(tmp, bank);
    return tmp.kc!;
  }
  return sk.kc;
}

function practiceTarget(practised: { correct: boolean; hint: boolean; level: number }[], baseP: number): number {
  if (!practised.length) return baseP < 0.3 ? 1 : baseP < 0.6 ? 2 : 3;
  const r = practised[practised.length - 1];
  const step = r.correct && r.hint ? 0 : r.correct ? 1 : -1;
  return Math.max(1, Math.min(5, r.level + step));
}

export function practiceNext(st: EngineState, bank: Bank, sid: string): NextPractice {
  const sk = st.skills[sid];
  const items = bank.pool(sid, "practice");
  if (!items.length) return { status: "none", reason: "no_practice_items" };
  const kcs = kcView(st, bank, sid);
  const order = (bank.skills[sid]?.kcs ?? []).map((x) => x.kc_id);
  const ord = (k: string) => (order.includes(k) ? order.indexOf(k) : 99);
  const knownItems = items.filter((i) => i.kc_ids.some((k) => k in kcs));
  const known = knownItems.length ? knownItems : items;
  const mu = irt.mean(sk.post);
  const practised = sk.responses.filter((r) => r.source === "practice");
  const count: Record<string, number> = {};
  for (const r of practised) count[r.item_id] = (count[r.item_id] ?? 0) + 1;
  const p0s = Object.values(kcs).map((k) => k.p0);
  const target = practiceTarget(practised, p0s.length ? Math.min(...p0s) : 0.5);
  const prev = practised.length ? practised[practised.length - 1] : null;
  const unseen = known.filter((i) => !(i.item_id in count));
  const repeat = !unseen.length;
  let open = unseen;
  if (repeat) {
    const cool = Math.min(C.PRACTICE_COOLDOWN, known.length - 1);
    const recent = new Set(cool > 0 ? practised.slice(-cool).map((r) => r.item_id) : []);
    const rest = known.filter((i) => !recent.has(i.item_id));
    open = rest.length ? rest : known;
  }
  const need = (i: BankItem): [number, number] => {
    const ps = i.kc_ids.filter((k) => k in kcs).map((k) => [kcs[k].p, ord(k)] as [number, number]);
    return ps.length ? sortBy(ps, (x) => x)[0] : [1, 99];
  };
  const up = prev === null || prev.correct;
  const rank = (cands: BankItem[]) =>
    sortBy(cands, (i) => [
      count[i.item_id] ?? 0,
      Math.abs(i.level - target),
      (up ? i.level < target : i.level > target) ? 1 : 0,
      irt.roundTo(need(i)[0], 9),
      need(i)[1],
      irt.roundTo(Math.abs(irt.p3pl(mu, i.irt.a, i.irt.b, i.irt.c) - 0.8), 9),
      i.item_id,
    ]);
  const levelNote = (it: BankItem) => {
    const lv = it.level;
    if (prev === null) return `starting at L${lv} from your estimate`;
    if (prev.correct && prev.hint) return `staying near L${prev.level}: the last one needed a hint (this one is L${lv})`;
    if (prev.correct) return lv > prev.level ? `last one right, so a step harder: L${lv}` : `last one right, but no harder question is left here: L${lv}`;
    return lv < prev.level ? `last one wrong, so a step easier: L${lv}` : `last one wrong, but no easier question is left here: L${lv}`;
  };
  const info = { target_level: target, seen: Object.keys(count).length, pool_size: known.length, repeat };
  const repeatNote = repeat ? ` You have seen all ${known.length} practice questions for this skill, so this one is a repeat.` : "";

  for (const m of activeMisconceptions(sk)) {
    const rep = open.filter((i) => i.targets_misconception === m);
    if (rep.length) {
      const it = rank(rep)[0];
      return {
        status: "question",
        item_id: it.item_id,
        mode: "repair",
        misconception: m,
        why: `Repairing a pattern in your answers: ${(bank.miscText[m] ?? m).toLowerCase()} (${levelNote(it)}).${repeatNote}`,
        ...info,
      };
    }
  }
  const it = rank(open)[0];
  const byNeed = (ks: string[]) => sortBy(ks, (k) => [kcs[k].p, ord(k)]);
  const kid = byNeed(it.kc_ids.filter((k) => k in kcs))[0] ?? it.kc_ids[0];
  const weakest = byNeed(Object.keys(kcs))[0] ?? kid;
  const name = bank.kcName(sid, kid).toLowerCase();
  const why = kid === weakest ? `Practising ${name}, your weakest part of this skill` : `Practising ${name}`;
  return { status: "question", item_id: it.item_id, mode: "weakest_kc", kc_id: kid, unlocked_level: target, why: `${why} (${levelNote(it)}).${repeatNote}`, ...info };
}

export function practiceSignals(st: EngineState, bank: Bank, sid: string): Signal[] {
  const sk = st.skills[sid];
  const out: Signal[] = [];
  if (sk.kc) {
    for (const [kid, k] of Object.entries(sk.kc)) {
      if (k.wrong_streak >= 3) out.push({ signal: "struggle", kc_id: kid, text: `3 wrong in a row on ${bank.kcName(sid, kid).toLowerCase()}`, action: "insert the prerequisite or a lower-level resource" });
    }
  }
  const pr = sk.responses.filter((r) => r.source === "practice");
  if (pr.length >= 4 && pr.filter((r) => r.hint).length / pr.length > 0.5) {
    out.push({ signal: "struggle", text: "hints used on more than half of the practice", action: "insert a lower-level resource" });
  }
  for (const m of activeMisconceptions(sk)) {
    const tried = pr.filter((r) => bank.items[r.item_id]?.targets_misconception === m).length;
    if (tried >= 2) out.push({ signal: "stuck_misconception", misconception: m, text: bank.miscText[m] ?? m, action: "switch the resource type (worked text ↔ video)" });
  }
  const cal = calibration(st);
  if (cal !== null && cal > 0.25) out.push({ signal: "overconfidence", text: `calibration score ${cal.toFixed(2)}`, action: "add self-explanation prompts" });
  return out;
}

export const isReady = (st: EngineState, sid: string) => st.skills[sid].ready_seq !== null || st.skills[sid].diag.state === "above_bar";

function reviewDue(sk: SkillRun) {
  const out: { kc_id: string; due: string[] }[] = [];
  for (const [kid, k] of Object.entries(sk.kc ?? {})) {
    const t = isoDate(k.learned_at);
    if (t !== null) out.push({ kc_id: kid, due: C.REVIEW_DAYS.map((d) => addDays(t, d)) });
  }
  return out;
}

export function canStartCheck(st: EngineState, sid: string): { ok: boolean; round?: number; reason?: string } {
  const sk = st.skills[sid];
  if (sk.mastered) return { ok: false, reason: "Already mastered." };
  if (!sk.covered) return { ok: false, reason: "No checked questions for this skill yet." };
  const last = sk.checks.length ? sk.checks[sk.checks.length - 1] : null;
  if (last && last.decision?.outcome === "almost" && last.second_round_possible) {
    return { ok: true, round: last.round + 1, reason: "Second round on the condition that failed." };
  }
  if (last && last.decision) {
    if (sk.ready_seq !== null && sk.ready_seq > (last.end_seq ?? 0)) return { ok: true, round: 1 };
    return { ok: false, reason: "Pass a topic test on this skill again; then the skill check reopens." };
  }
  if (isReady(st, sid)) return { ok: true, round: 1 };
  return { ok: false, reason: "Unlocks when you pass the topic tests for this skill." };
}

function checkFinish(st: EngineState, bank: Bank) {
  const chk = st.active_check;
  if (!chk) return;
  const sk = st.skills[chk.skill_id];
  const dec = evaluateCheck(st, bank, chk.skill_id);
  chk.decision = dec;
  chk.end_seq = st.seq;
  const remaining = bank.pool(chk.skill_id, "mastery").filter((i) => !st.seen.includes(i.item_id));
  chk.second_round_possible = dec.outcome === "almost" && chk.round === 1 && remaining.length > 0;
  sk.checks.push(chk);
  if (dec.outcome === "mastered") {
    const t = isoDate(st.now);
    sk.mastered = { at: st.now, evidence: dec.evidence, retention_due: t === null ? [] : C.RETENTION_DAYS.map((d) => addDays(t, d)) };
  }
  st.active_check = null;
}

export function certPosterior(st: EngineState, bank: Bank, sid: string): [number[], CheckDecision["evidence"]] {
  const sk = st.skills[sid];
  let post = irt.normalPrior(0, 1);
  let fromPractice: ResponseRec[] = [];
  if (sk.ready_seq !== null) {
    fromPractice = sk.responses.filter((r) => r.source === "practice" && !r.hint && r.seq >= sk.ready_seq!).slice(-C.CERT_PRACTICE_N);
  }
  const used = { diagnostic: 0, mastery: 0, practice: fromPractice.length };
  const keep = new Set(fromPractice);
  for (const r of sk.responses) {
    let w: number;
    const g = r.correct && r.confidence === "guess" ? C.GUESS_FACTOR : 1;
    if (r.source === "diagnostic" || r.source === "mastery") {
      w = C.W_PROCTORED * g * speedFactor(r.speed, r.correct);
      used[r.source] += 1;
    } else if (keep.has(r)) w = C.W_PRACTICE * g;
    else continue;
    const it = bank.items[r.item_id].irt;
    post = irt.update(post, it.a, it.b, it.c, r.correct, w * decay(st, r.at));
  }
  return [post, used];
}

export function evaluateCheck(st: EngineState, bank: Bank, sid: string): CheckDecision {
  const sk = st.skills[sid];
  const [post, used] = certPosterior(st, bank, sid);
  const p = irt.probAbove(post, sk.bar);
  const proct = sk.responses.filter((r) => r.source === "diagnostic" || r.source === "mastery");
  const kcs = bank.skills[sid]?.kcs ?? [];
  const missingKc = kcs.filter((k) => !proct.some((r) => r.correct && r.level >= 2 && r.kc_ids.includes(k.kc_id)));
  const l3 = proct.some((r) => r.correct && r.level >= 3);
  const transfer = proct.some((r) => r.correct && r.transfer);
  const live = activeMisconceptions(sk);
  const m4Applicable = bank.pool(sid, "mastery").some((i) => i.format === "short_answer");
  const m4Pass = !m4Applicable || sk.responses.some((r) => r.correct && r.format === "short_answer" && r.source === "mastery");
  const conds: Condition[] = [
    { id: "M1", label: "Ability is above the bar with high probability", test: `P(θ > θ*) = ${p.toFixed(2)} (needs ≥ ${C.M1_P})`, pass: p >= C.M1_P },
    { id: "M2", label: "All of the skill was tested, at depth", test: "every KC correct at L2+, one correct at L3+, one correct transfer item", pass: !missingKc.length && l3 && transfer },
    { id: "M3", label: "No live misconception", test: "no misconception with α/(α+β) ≥ 0.5", pass: !live.length },
    {
      id: "M4",
      label: "Open answer meets the rubric",
      test: m4Applicable ? "a written explanation in the check meets its rubric" : "not applicable: this check has no open-answer item",
      pass: m4Pass,
      applicable: m4Applicable,
    },
  ];
  const reasons: string[] = [];
  if (p < C.M1_P) reasons.push(`Your tested answers give a ${Math.round(p * 100)}% chance of being above the bar; the rule needs ${Math.round(C.M1_P * 100)}%.`);
  for (const k of missingKc) reasons.push(`No correct proctored answer yet on ${k.name.toLowerCase()} at level 2 or above.`);
  if (!l3) reasons.push("No correct answer yet on a 'choose' (level 3) or harder question.");
  if (!transfer) reasons.push("No correct transfer item in the goal context yet.");
  for (const m of live) reasons.push(`A misconception is still live: ${(bank.miscText[m] ?? m).toLowerCase()}.`);
  if (!m4Pass) reasons.push("No written explanation in a mastery check has met its rubric yet.");
  const fails = conds.filter((c) => !c.pass).length;
  const outcome = fails === 0 ? "mastered" : p >= C.ALMOST_P && fails === 1 ? "almost" : "not_yet";
  return {
    skill_id: sid,
    outcome,
    p_above: irt.roundTo(p, 4),
    theta: irt.roundTo(irt.mean(post), 4),
    se: irt.roundTo(irt.sd(post), 4),
    conditions: conds,
    reasons,
    next_targets: [...missingKc.map((k) => k.kc_id), ...live],
    evidence: used,
  };
}

export function checkNext(st: EngineState, bank: Bank): NextCheck {
  const chk = st.active_check;
  if (!chk) return { status: "stop", stop_reason: "no_check" };
  const sid = chk.skill_id;
  const sk = st.skills[sid];
  const n = chk.responses.length;
  const avail = bank.pool(sid, "mastery").filter((i) => !st.seen.includes(i.item_id));
  if (n >= C.CHECK_MAX || !avail.length) return { status: "stop", stop_reason: avail.length ? "item_cap" : "pool_used" };
  const [post] = certPosterior(st, bank, sid);
  const p = irt.probAbove(post, sk.bar);
  const ev = evaluateCheck(st, bank, sid);
  if (n >= C.CHECK_MIN && (ev.outcome === "mastered" || p <= C.STOP_LO)) return { status: "stop", stop_reason: "decided" };
  const proct = sk.responses.filter((r) => r.source === "diagnostic" || r.source === "mastery");
  const missing = (bank.skills[sid]?.kcs ?? [])
    .filter((k) => !proct.some((r) => r.correct && r.level >= 2 && r.kc_ids.includes(k.kc_id)))
    .map((k) => k.kc_id);
  const mu = irt.mean(post);
  const explain = avail.filter((i) => i.format === "short_answer");
  const rest = avail.filter((i) => i.format !== "short_answer");
  const askedExplain = chk.responses.some((j) => sk.responses[j].format === "short_answer");
  const wantExplain = explain.length > 0 && !askedExplain && !ev.conditions[3].pass;
  if (!rest.length && !wantExplain) return { status: "stop", stop_reason: "pool_used" };
  let cands = rest;
  let code = "most_informative";
  const cover = rest.filter((i) => i.level >= 2 && i.kc_ids.some((k) => missing.includes(k)));
  if (wantExplain && (n >= 2 || !rest.length)) {
    cands = explain;
    code = "explain";
  } else if (cover.length) {
    cands = cover;
    code = "cover_kc";
  } else if (mu > sk.bar && !proct.some((r) => r.correct && r.transfer) && rest.some((i) => i.transfer)) {
    cands = rest.filter((i) => i.transfer);
    code = "transfer";
  } else if (!proct.some((r) => r.correct && r.level >= 3) && rest.some((i) => i.level >= 3)) {
    cands = rest.filter((i) => i.level >= 3);
    code = "depth";
  }
  const item = seededPick(st, chk.session_id, n, cands, mu);
  return { status: "question", item_id: item.item_id, reason_codes: [code], why: whyText(bank, item) };
}

export const STATE_LABEL: Record<DiagState, string> = {
  above_bar: "Above the bar",
  below_bar: "Below the bar",
  uncertain: "Uncertain",
  inferred_above: "Inferred above (not tested)",
  inferred_below: "Inferred below (not tested)",
  not_reached: "Not reached",
  not_covered: "No questions yet",
};

export function calibration(st: EngineState): number | null {
  const c = st.calibration;
  return c.n ? irt.roundTo(c.sum / c.n, 4) : null;
}

export function skillSummary(st: EngineState, bank: Bank, sid: string): SkillSummary {
  const sk = st.skills[sid];
  const mu = irt.mean(sk.post);
  const se = irt.sd(sk.post);
  const p = pAbove(sk);
  const counts = { diagnostic: 0, practice: 0, mastery: 0, test: 0 };
  for (const r of sk.responses) counts[r.source] += 1;
  const lastCheck = sk.checks.length ? (sk.checks[sk.checks.length - 1].decision ?? null) : null;
  const status = sk.mastered
    ? "mastered"
    : lastCheck
      ? `check_${lastCheck.outcome}`
      : sk.ready_seq !== null
        ? "ready"
        : sk.practice_started
          ? "practising"
          : (sk.diag.state ?? (sk.covered ? "not_tested" : "not_covered"));
  const kcs = kcView(st, bank, sid);
  return {
    skill_id: sid,
    name: sk.name,
    required_level: sk.required_level,
    bar: irt.roundTo(sk.bar, 4),
    theta: irt.roundTo(mu, 4),
    se: irt.roundTo(se, 4),
    p_above: irt.roundTo(p, 4),
    mastery: irt.roundTo(irt.phi(mu), 4),
    diag_state: sk.diag.state,
    status,
    inferred_from: sk.inferred,
    evidence: { tested: counts.diagnostic + counts.mastery + counts.test, practice: counts.practice, prior_sources: sk.prior.sources.map((s) => s.label) },
    misconceptions: activeMisconceptions(sk).map((m) => ({ id: m, text: bank.miscText[m] ?? m, belief: irt.roundTo(sk.misconceptions[m][0] / (sk.misconceptions[m][0] + sk.misconceptions[m][1]), 4) })),
    kcs: (bank.skills[sid]?.kcs ?? []).map((k) => ({ kc_id: k.kc_id, name: k.name, p_learned: irt.roundTo(kcs[k.kc_id].p, 4) })),
    ready: isReady(st, sid),
    last_check: lastCheck,
    mastered: sk.mastered,
    review_due: reviewDue(sk),
  };
}

const PLAN_ACTION: Record<string, ReportSkill["plan_action"]> = {
  above_bar: "skip",
  inferred_above: "skip",
  uncertain: "practice",
  below_bar: "foundation",
  inferred_below: "foundation",
  not_reached: "assess",
  not_covered: "assess",
};

export function diagnosticReport(st: EngineState, bank: Bank): DiagnosticReport {
  return {
    session_id: st.diagnostic.session_id,
    status: st.diagnostic.status,
    stop_reason: st.diagnostic.stop_reason,
    answered: st.diagnostic.answered,
    elapsed_sec: Math.round(st.diagnostic.elapsed_sec),
    calibration: calibration(st),
    skills: st.order.map((sid) => {
      const s = skillSummary(st, bank, sid);
      const state: DiagState = st.skills[sid].diag.state ?? (st.skills[sid].covered ? "not_reached" : "not_covered");
      return { ...s, state, plan_action: PLAN_ACTION[state] ?? "assess", items_used: st.skills[sid].diag.n };
    }),
  };
}
