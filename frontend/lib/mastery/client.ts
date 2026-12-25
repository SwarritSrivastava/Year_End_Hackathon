import { ApiError } from "@/lib/api/types";
import { post, request } from "@/lib/api/http";
import * as irt from "./irt";
import * as E from "./engine";
import type { AnswerValue, BankItem, CheckDecision, Confidence, GoalSkill, ItemFormat, MasteryEvent, Pool, SkillMeta } from "./types";
import { dashboardApi } from "@/lib/api/dashboard-http";

export type Rendered = {
  question_id: string;
  skill_id: string;
  kc_ids: string[];
  level: number;
  level_name: string;
  difficulty: "easy" | "medium" | "hard";
  format: ItemFormat;
  transfer: boolean;
  expected_time_sec: number;
  stem: string;
  code?: string;
  options: string[];
  reason_options?: string[];
  hint?: string;
  type: string;
  topic_id: string | null;
  unit?: string | null;
  steps?: string[];
  blanks?: { kind: "number" | "text" }[];
  max_chars?: number;
  min_words?: number;
  rubric_points?: number;
  rubric_hint?: string | null;
};

export type Grade = {
  correct: boolean;
  misconception: string | null;
  answer?: number;
  reason_answer?: number;
  feedback?: string;
  explanation?: string;
  score?: number;
  answer_text?: string;
  answer_set?: number[];
  answer_order?: number[];
  blanks_ok?: boolean[];
  rubric?: { text: string; met: boolean }[];
  graded_by?: string;
  prism_feedback?: boolean;
  attempt_id?: string;
  time_sec?: number;
  reopened?: boolean;
};

export type AnswerInput = {
  choice: number | null;
  reason_choice?: number | null;
  response?: AnswerValue | null;
  confidence?: Confidence | null;
  hint?: boolean;
  time_spent_sec: number;
};

type Store = {
  version: 1;
  bank_version: string;
  goal_id: string;
  goal_name: string;
  goal: GoalSkill[];
  priors: Record<string, irt.Prior>;
  claims: Record<string, number>;
  events: MasteryEvent[];
};

export type Context = Omit<Store, "version" | "bank_version" | "events">;

const SOURCE = { practice: "exercise", mastery: "mastery_check", test: "scheduled_test", diagnostic: "diagnostic" } as const;

async function loadBank() {
  const b = await request<{ skills: SkillMeta[]; items: BankItem[] }>("/mastery/bank");
  return new E.Bank(b.skills, b.items);
}

async function loadContext(studentId: string): Promise<Context> {
  const { overview, goal_requirements } = await dashboardApi.getOverview(studentId);
  const goal = goal_requirements.map((g) => ({
    skill_id: g.skill_id,
    name: g.name,
    required_level: g.required_level,
    weight: (g.importance ?? 1) * g.required_level,
  }));
  return {
    goal_id: overview.goal_id,
    goal_name: overview.goal_name,
    goal,
    priors: E.priorsFromProfile({ self_declared_skills: overview.self_ratings }, goal.map((g) => g.skill_id)),
    claims: overview.self_ratings,
  };
}

let bankPromise: Promise<E.Bank> | null = null;

export const render = (qid: string) => request<Rendered>(`/questions/${encodeURIComponent(qid)}`);

export const gradeAnswer = (qid: string, source: Pool | "test", body: AnswerInput & { session_id: string | null }) =>
  post<Grade>(`/questions/${encodeURIComponent(qid)}/grade`, {
    choice: body.choice,
    reason_choice: body.reason_choice ?? null,
    ...(body.response !== undefined ? { response: body.response } : {}),
    confidence: body.confidence ?? null,
    hint: !!body.hint,
    time_spent_sec: body.time_spent_sec,
    session_id: body.session_id,
    source: SOURCE[source],
  });

export { append as appendEvent };

export function bank(): Promise<E.Bank> {
  bankPromise ??= loadBank().catch((e) => {
    bankPromise = null;
    throw e;
  });
  return bankPromise;
}

const key = (id: string) => `lb.mastery.${id}`;
const memory = new Map<string, Store>();
const synced = new Map<string, Promise<void>>();
let saveChain: Promise<unknown> = Promise.resolve();

function readLocal(id: string): Store | null {
  try {
    const raw = localStorage.getItem(key(id));
    if (raw) return JSON.parse(raw) as Store;
  } catch {}
  return memory.get(id) ?? null;
}

function writeLocal(id: string, s: Store | null) {
  if (s) memory.set(id, s);
  else memory.delete(id);
  try {
    if (s) localStorage.setItem(key(id), JSON.stringify(s));
    else localStorage.removeItem(key(id));
  } catch {}
}

function syncFromServer(id: string): Promise<void> {
  let p = synced.get(id);
  if (!p) {
    p = request<{ store: Store | null }>("/me/mastery/log")
      .then(({ store }) => {
        const local = readLocal(id);
        if (store && Array.isArray(store.events) && (!local || store.events.length >= local.events.length)) writeLocal(id, store);
        else if (local && (!store || local.events.length > store.events.length)) pushToServer(local);
      })
      .catch(() => {
        synced.delete(id);
      });
    synced.set(id, p);
  }
  return p;
}

function pushToServer(s: Store | null) {
  saveChain = saveChain
    .then(() => (s ? post("/me/mastery/log", { store: s }, "PUT") : post("/me/mastery/log", undefined, "DELETE")))
    .catch(() => undefined);
}

function readStore(id: string): Store | null {
  return readLocal(id);
}

function writeStore(id: string, s: Store) {
  writeLocal(id, s);
  pushToServer(s);
}

const goalChecked = new Set<string>();

export const recheckGoal = (studentId: string) => goalChecked.delete(studentId);

async function followGoal(studentId: string, s: Store): Promise<Store> {
  if (goalChecked.has(studentId)) return s;
  const ctx = await loadContext(studentId).catch(() => null);
  if (!ctx) return s;
  goalChecked.add(studentId);
  if (ctx.goal_id === s.goal_id) return s;
  const next = { ...readStore(studentId)!, ...ctx };
  writeStore(studentId, next);
  return next;
}

export async function loadStore(studentId: string, opts: { create?: boolean } = {}): Promise<Store | null> {
  const b = await bank();
  await syncFromServer(studentId);
  const s = readStore(studentId);
  if (s) return followGoal(studentId, s);
  if (!opts.create) return null;
  const ctx = await loadContext(studentId);
  goalChecked.add(studentId);
  const fresh: Store = { version: 1, bank_version: Object.keys(b.items).length.toString(), ...ctx, events: [] };
  writeStore(studentId, fresh);
  return fresh;
}

export async function model(studentId: string, opts: { create?: boolean } = { create: true }) {
  const b = await bank();
  const s = await loadStore(studentId, opts);
  if (!s) return null;
  const st = E.replay(studentId, s.goal, s.priors, b, s.events);
  return { bank: b, store: s, state: st };
}

async function append(studentId: string, ev: MasteryEvent) {
  const s = await loadStore(studentId, { create: true });
  s!.events.push({ ...ev, at: ev.at ?? new Date().toISOString() } as MasteryEvent);
  writeStore(studentId, s!);
}

export async function diagnosticStart(studentId: string) {
  const m = await model(studentId);
  if (!m) throw new ApiError(409, "Finish setting up your profile first.");
  if (!m.store.goal.length) throw new ApiError(422, "We don't have skills mapped for this goal yet, so there's nothing to test.");
  if (m.state.diagnostic.status === "none") {
    await append(studentId, { type: "diagnostic_start", session_id: `dg_${Date.now().toString(36)}` });
    return (await model(studentId))!;
  }
  return m;
}

export async function diagnosticNext(studentId: string, focus?: string | null) {
  const m = (await model(studentId))!;
  const nx = E.diagnosticNext(m.state, m.bank, focus);
  if (nx.status === "stop" && m.state.diagnostic.status === "active") {
    await append(studentId, { type: "diagnostic_end", reason: nx.stop_reason });
    return { m: (await model(studentId))!, nx };
  }
  return { m, nx };
}

export async function diagnosticAnswer(studentId: string, qid: string, input: AnswerInput, focus?: string | null) {
  const m = (await model(studentId))!;
  const nx = E.diagnosticNext(m.state, m.bank, focus);
  if (nx.status !== "question" || nx.item_id !== qid) throw new ApiError(409, "That question was already answered.");
  const g = await gradeAnswer(qid, "diagnostic", { ...input, session_id: m.state.diagnostic.session_id });
  await append(studentId, {
    type: "response",
    item_id: qid,
    source: "diagnostic",
    session_id: m.state.diagnostic.session_id ?? undefined,
    correct: g.correct,
    misconception: g.misconception,
    confidence: input.confidence ?? null,
    time_sec: g.time_sec ?? input.time_spent_sec,
    ...(g.reopened ? { reopened: true } : {}),
  });
  return { grade: g, ...(await diagnosticNext(studentId, focus)) };
}

export async function diagnosticTimeUp(studentId: string) {
  const m = (await model(studentId))!;
  if (m.state.diagnostic.status === "active") await append(studentId, { type: "diagnostic_end", reason: "time_budget" });
}

export async function practiceNext(studentId: string, skillId: string) {
  const m = (await model(studentId))!;
  const nx = E.practiceNext(m.state, m.bank, skillId);
  const question = nx.status === "question" ? await render(nx.item_id) : null;
  return { m, nx, question, signals: E.practiceSignals(m.state, m.bank, skillId) };
}

export async function practiceAnswer(studentId: string, skillId: string, qid: string, input: AnswerInput) {
  const before = (await model(studentId))!;
  const g = await gradeAnswer(qid, "practice", { ...input, session_id: "practice" });
  await append(studentId, {
    type: "response",
    item_id: qid,
    source: "practice",
    session_id: "practice",
    correct: g.correct,
    misconception: g.misconception,
    confidence: input.confidence ?? null,
    hint: !!input.hint,
    time_sec: input.time_spent_sec,
  });
  const after = (await model(studentId))!;
  return {
    grade: g,
    before: E.skillSummary(before.state, before.bank, skillId),
    after: E.skillSummary(after.state, after.bank, skillId),
    becameReady: !E.isReady(before.state, skillId) && E.isReady(after.state, skillId),
  };
}

export async function checkStart(studentId: string, skillId: string) {
  const m = (await model(studentId))!;
  if (m.state.active_check) return m;
  const ok = E.canStartCheck(m.state, skillId);
  if (!ok.ok) throw new ApiError(409, ok.reason ?? "The check is locked.");
  await append(studentId, { type: "check_start", session_id: `mc_${Date.now().toString(36)}`, skill_id: skillId, round: ok.round ?? 1 });
  return (await model(studentId))!;
}

export async function checkNext(studentId: string) {
  const m = (await model(studentId))!;
  const nx = E.checkNext(m.state, m.bank);
  const question = nx.status === "question" ? await render(nx.item_id) : null;
  return { m, nx, question };
}

export async function checkAnswer(studentId: string, qid: string, input: AnswerInput) {
  const m = (await model(studentId))!;
  const nx = E.checkNext(m.state, m.bank);
  if (nx.status !== "question" || nx.item_id !== qid) throw new ApiError(409, "That question was already answered.");
  const g = await gradeAnswer(qid, "mastery", { ...input, session_id: m.state.active_check?.session_id ?? null });
  await append(studentId, {
    type: "response",
    item_id: qid,
    source: "mastery",
    session_id: m.state.active_check?.session_id,
    correct: g.correct,
    misconception: g.misconception,
    confidence: input.confidence ?? null,
    time_sec: g.time_sec ?? input.time_spent_sec,
    ...(g.reopened ? { reopened: true } : {}),
  });
}

export async function checkFinish(studentId: string): Promise<{ decision: CheckDecision; certifiedBy: "server" | "browser" }> {
  const m = (await model(studentId))!;
  const chk = m.state.active_check;
  if (!chk) throw new ApiError(409, "No check is running.");
  const local = E.evaluateCheck(m.state, m.bank, chk.skill_id);
  let server: CheckDecision | null = null;
  try {
    server = await post<CheckDecision>("/me/mastery/certify", {
      skill_id: chk.skill_id,
      goal_skills: m.store.goal,
      priors: m.store.priors,
      events: m.store.events,
    });
  } catch {
    server = null;
  }
  await append(studentId, { type: "check_end" });
  return { decision: server ?? local, certifiedBy: server ? "server" : "browser" };
}

export async function summaries(studentId: string) {
  const m = await model(studentId);
  if (!m) return null;
  return {
    goal_name: m.store.goal_name,
    goal_id: m.store.goal_id,
    diagnostic: E.diagnosticReport(m.state, m.bank),
    skills: m.state.order.map((sid) => ({
      ...E.skillSummary(m.state, m.bank, sid),
      covered: m.state.skills[sid].covered,
      can_check: E.canStartCheck(m.state, sid),
      signals: E.practiceSignals(m.state, m.bank, sid),
    })),
    calibration: E.calibration(m.state),
    active_check: m.state.active_check ? { skill_id: m.state.active_check.skill_id, answered: m.state.active_check.responses.length, round: m.state.active_check.round } : null,
  };
}

export type Summaries = NonNullable<Awaited<ReturnType<typeof summaries>>>;
export type SkillView = Summaries["skills"][number];
