import * as E from "./engine";
import * as irt from "./irt";
import * as M from "./client";
import type { BankItem, EngineState, MasteryEvent } from "./types";
import type { Schedule } from "@/lib/api/dashboard-types";
import { ApiError } from "@/lib/api/types";

export const TEST_MAX_ITEMS = 6;
export const TEST_TIME_FACTOR = 1.25;

export type PlannedTest = {
  test_id: string;
  date: string;
  title: string;
  skill_ids: string[];
  modules: string[];
  topics: string[];
  after: string;
};

const PART = /\s*\(part\)\s*$/;
const CHECK_TASK = /adaptive check|level (re-)?check/i;

export function planTests(s: Schedule, testable: Set<string>, names: Record<string, string>): PlannedTest[] {
  const last = new Map<string, { idx: number; skill_id: string; item_id: string; topic: string; part: boolean }>();
  s.calendar.forEach((d, idx) =>
    d.tasks.forEach((t) => {
      if (t.type !== "new") return;
      const topic = t.title.replace(PART, "");
      if (CHECK_TASK.test(topic)) return;
      last.set(`${t.item_id}|${topic}`, { idx, skill_id: t.skill_id, item_id: t.item_id, topic, part: PART.test(t.title) });
    }),
  );
  const byDate = new Map<string, PlannedTest>();
  for (const l of [...last.values()].sort((a, b) => a.idx - b.idx || (a.topic < b.topic ? -1 : 1))) {
    if (l.part || !testable.has(l.skill_id)) continue;
    const date = s.calendar[l.idx].date;
    const t = byDate.get(date) ?? { test_id: "", date, title: "", skill_ids: [], modules: [], topics: [], after: date };
    if (!t.skill_ids.includes(l.skill_id)) t.skill_ids.push(l.skill_id);
    if (!t.modules.includes(l.item_id)) t.modules.push(l.item_id);
    t.topics.push(l.topic);
    byDate.set(date, t);
  }
  return [...byDate.values()].map((t) => ({
    ...t,
    test_id: `tt_${hash([...t.topics].sort().join("|")).toString(36)}_${t.date}`,
    title:
      t.topics.length <= 2
        ? `Topic test: ${t.topics.map(shortTopic).join(", ")}`.slice(0, 150)
        : `Topic test: ${t.skill_ids.map((sid) => names[sid] ?? sid).join(" + ")}`.slice(0, 150),
  }));
}

function shortTopic(title: string) {
  const i = title.indexOf(": ");
  return i >= 0 ? title.slice(i + 2) : title;
}

export function testableSkills(bank: E.Bank): Set<string> {
  return new Set(Object.values(bank.items).filter((i) => i.pool === "practice" || i.pool === "diagnostic").map((i) => i.skill_id));
}

export type TestAnswer = {
  item_id: string;
  skill_id: string;
  level: number;
  correct: boolean;
  time_sec: number;
  expected_sec: number;
  speed: E.Speed | null;
  kc_ids: string[];
  confidence: string | null;
  misconception: string | null;
};

export type TestRecord = {
  test_id: string;
  session_id: string;
  title: string;
  skill_ids: string[];
  item_ids: string[];
  limit_sec: number;
  started_at: string | null;
  ended_at: string | null;
  end_reason: "finished" | "time_up" | "ended" | null;
  answers: TestAnswer[];
  used_sec: number;
  plan_version: number | null;
};

type TestStart = Extract<MasteryEvent, { type: "test_start" }>;

export function testRecords(events: MasteryEvent[], bank: E.Bank): Map<string, TestRecord> {
  const bySession = new Map<string, TestRecord>();
  const out = new Map<string, TestRecord>();
  for (const ev of events) {
    if (ev.type === "test_start") {
      const r: TestRecord = {
        test_id: ev.test_id,
        session_id: ev.session_id,
        title: ev.title,
        skill_ids: ev.skill_ids,
        item_ids: ev.item_ids,
        limit_sec: ev.limit_sec,
        started_at: ev.at ?? null,
        ended_at: null,
        end_reason: null,
        answers: [],
        used_sec: 0,
        plan_version: null,
      };
      bySession.set(ev.session_id, r);
      out.set(ev.test_id, r);
    } else if (ev.type === "test_end") {
      const r = bySession.get(ev.session_id);
      if (r && !r.ended_at) {
        r.ended_at = ev.at ?? new Date().toISOString();
        r.end_reason = ev.reason;
      }
    } else if (ev.type === "test_synced") {
      const r = bySession.get(ev.session_id);
      if (r) r.plan_version = ev.version;
    } else if (ev.type === "response" && ev.source === "test" && ev.session_id) {
      const r = bySession.get(ev.session_id);
      const it = bank.items[ev.item_id];
      if (!r || !it || r.ended_at) continue;
      r.answers.push({
        item_id: it.item_id,
        skill_id: it.skill_id,
        level: it.level,
        correct: !!ev.correct,
        time_sec: Number(ev.time_sec || 0),
        expected_sec: it.expected_time_sec,
        speed: E.speedOf("test", ev, it.expected_time_sec),
        kc_ids: it.kc_ids,
        confidence: ev.confidence ?? null,
        misconception: ev.misconception && ev.misconception !== "careless" ? ev.misconception : null,
      });
      r.used_sec += Math.min(Number(ev.time_sec || 0), E.C.ITEM_TIME_CAP);
    }
  }
  return out;
}

export async function loadRecords(studentId: string) {
  const m = await M.model(studentId, { create: false });
  const b = await M.bank();
  return { records: m ? testRecords(m.store.events, b) : new Map<string, TestRecord>(), bank: b, state: m?.state ?? null };
}

function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function pickItems(bank: E.Bank, st: EngineState | null, skillIds: string[], seed: string, answered: Set<string>): BankItem[] {
  const per = Math.max(2, Math.floor(TEST_MAX_ITEMS / Math.max(1, skillIds.length)));
  const seen = new Set(st?.seen ?? []);
  const seenFam = new Set([...seen, ...answered].map((id) => bank.items[id]?.family_id).filter(Boolean));
  const used = (i: BankItem) => Number(seen.has(i.item_id) || answered.has(i.item_id) || seenFam.has(i.family_id));
  const out: BankItem[] = [];
  for (const sid of skillIds) {
    const pool = [...bank.pool(sid, "practice"), ...bank.pool(sid, "diagnostic")];
    const targets = [1, 2, 3, 4, 2, 3];
    const chosen: BankItem[] = [];
    for (let k = 0; k < per && chosen.length < pool.length; k++) {
      const target = targets[k % targets.length];
      const left = pool.filter((i) => !chosen.includes(i));
      left.sort(
        (a, b) =>
          used(a) - used(b) ||
          Math.abs(a.level - target) - Math.abs(b.level - target) ||
          hash(seed + a.item_id) - hash(seed + b.item_id),
      );
      chosen.push(left[0]);
    }
    out.push(...chosen.sort((a, b) => a.level - b.level));
  }
  return out.slice(0, TEST_MAX_ITEMS);
}

export const limitFor = (items: BankItem[]) => Math.ceil((items.reduce((a, i) => a + i.expected_time_sec, 0) * TEST_TIME_FACTOR) / 30) * 30;

export async function testStart(studentId: string, spec: { test_id: string; title: string; skill_ids: string[] }): Promise<TestRecord> {
  const m = await M.model(studentId);
  if (!m) throw new ApiError(409, "Finish setting up your profile first.");
  const recs = testRecords(m.store.events, m.bank);
  const prev = recs.get(spec.test_id);
  if (prev && !prev.ended_at) return prev;
  const skills = spec.skill_ids.filter((s) => m.bank.pool(s, "practice").length + m.bank.pool(s, "diagnostic").length > 0);
  if (!skills.length) throw new ApiError(422, "There are no checked questions for this module yet, so there is no test to take.");
  const session_id = `st_${Date.now().toString(36)}`;
  const answered = new Set([...recs.values()].flatMap((r) => r.answers.map((a) => a.item_id)));
  const items = pickItems(m.bank, m.state, skills, `${studentId}|${spec.test_id}|${session_id}`, answered);
  const ev: TestStart = {
    type: "test_start",
    test_id: spec.test_id,
    session_id,
    title: spec.title.slice(0, 160),
    skill_ids: skills,
    item_ids: items.map((i) => i.item_id),
    limit_sec: limitFor(items),
  };
  await M.appendEvent(studentId, ev);
  return (await loadRecords(studentId)).records.get(spec.test_id)!;
}

export async function testCurrent(studentId: string, testId: string) {
  const { records } = await loadRecords(studentId);
  const r = records.get(testId) ?? null;
  if (!r) return { record: null, question: null };
  const next = r.ended_at ? undefined : r.item_ids[r.answers.length];
  return { record: r, question: next ? await M.render(next) : null };
}

export async function testAnswer(studentId: string, testId: string, qid: string, input: M.AnswerInput) {
  const { records } = await loadRecords(studentId);
  const r = records.get(testId);
  if (!r || r.ended_at) throw new ApiError(409, "This test has ended.");
  if (!r.item_ids.includes(qid)) throw new ApiError(409, "That question isn't part of this test.");
  if (r.answers.some((a) => a.item_id === qid)) throw new ApiError(409, "That question was already answered.");
  const g = await M.gradeAnswer(qid, "test", { ...input, session_id: r.session_id });
  await M.appendEvent(studentId, {
    type: "response",
    item_id: qid,
    source: "test",
    session_id: r.session_id,
    correct: g.correct,
    misconception: g.misconception,
    confidence: input.confidence ?? null,
    time_sec: g.time_sec ?? input.time_spent_sec,
    ...(g.reopened ? { reopened: true } : {}),
  });
  return g;
}

export async function testEnd(studentId: string, testId: string, reason: "finished" | "time_up" | "ended") {
  const { records } = await loadRecords(studentId);
  const r = records.get(testId);
  if (r && !r.ended_at) await M.appendEvent(studentId, { type: "test_end", session_id: r.session_id, reason });
}

export async function markSynced(studentId: string, sessionId: string, version: number | null) {
  await M.appendEvent(studentId, { type: "test_synced", session_id: sessionId, version });
}

export type SkillChange = {
  skill_id: string;
  name: string;
  required_level: number;
  before: number;
  after: number;
  without_speed: number;
};

export type KcResult = { skill_id: string; kc_id: string; name: string; correct: number; total: number };
export type MistakeResult = { misconception_id: string; skill_id: string; text: string; count: number; sure: number };
export type AnswerReview = TestAnswer & { stem: string; explanation: string | null; kc_names: string[]; mistake_text: string | null };

export type TestResult = {
  record: TestRecord;
  correct: number;
  answered: number;
  not_reached: number;
  speed: { fast: number; slow: number; normal: number };
  skills: SkillChange[];
  by_kc: KcResult[];
  sure_wrong: number;
  mistakes: MistakeResult[];
  review: AnswerReview[];
};

const masteryOf = (st: EngineState, sid: string) => irt.roundTo(irt.phi(irt.mean(st.skills[sid].post)), 4);

export async function testResult(studentId: string, testId: string): Promise<TestResult> {
  const m = await M.model(studentId, { create: false });
  if (!m) throw new ApiError(409, "No test found.");
  const r = testRecords(m.store.events, m.bank).get(testId);
  if (!r || !r.ended_at) throw new ApiError(409, "This test isn't finished yet.");
  const mine = (e: MasteryEvent) => e.type === "response" && e.source === "test" && e.session_id === r.session_id;
  const without = E.replay(studentId, m.store.goal, m.store.priors, m.bank, m.store.events.filter((e) => !mine(e)));
  const noSpeed = E.replay(
    studentId,
    m.store.goal,
    m.store.priors,
    m.bank,
    m.store.events.map((e) => (mine(e) ? { ...e, time_sec: 0 } : e)),
  );
  const skills = r.skill_ids
    .filter((sid) => sid in m.state.skills)
    .map((sid) => ({
      skill_id: sid,
      name: m.state.skills[sid].name,
      required_level: m.state.skills[sid].required_level,
      before: masteryOf(without, sid),
      after: masteryOf(m.state, sid),
      without_speed: masteryOf(noSpeed, sid),
    }));
  const speed = { fast: 0, slow: 0, normal: 0 };
  for (const a of r.answers) if (a.speed) speed[a.speed] += 1;
  const kcRows = new Map<string, KcResult>();
  for (const sid of r.skill_ids)
    for (const k of m.bank.skills[sid]?.kcs ?? []) kcRows.set(`${sid}|${k.kc_id}`, { skill_id: sid, kc_id: k.kc_id, name: k.name, correct: 0, total: 0 });
  const mistakes = new Map<string, MistakeResult>();
  for (const a of r.answers) {
    for (const k of a.kc_ids) {
      const row = kcRows.get(`${a.skill_id}|${k}`);
      if (!row) continue;
      row.total += 1;
      if (a.correct) row.correct += 1;
    }
    if (!a.correct && a.misconception) {
      const mm = mistakes.get(a.misconception) ?? { misconception_id: a.misconception, skill_id: a.skill_id, text: m.bank.miscText[a.misconception] ?? a.misconception, count: 0, sure: 0 };
      mm.count += 1;
      if (a.confidence === "sure") mm.sure += 1;
      mistakes.set(a.misconception, mm);
    }
  }
  const review: AnswerReview[] = r.answers.map((a) => {
    const it = m.bank.items[a.item_id];
    return {
      ...a,
      stem: it?.stem ?? "",
      explanation: it?.explanation ?? null,
      kc_names: a.kc_ids.map((k) => m.bank.kcName(a.skill_id, k)),
      mistake_text: a.misconception ? (m.bank.miscText[a.misconception] ?? null) : null,
    };
  });
  return {
    by_kc: [...kcRows.values()].filter((k) => k.total > 0),
    sure_wrong: r.answers.filter((a) => !a.correct && a.confidence === "sure").length,
    mistakes: [...mistakes.values()].sort((a, b) => b.count - a.count || b.sure - a.sure),
    review,
    record: r,
    correct: r.answers.filter((a) => a.correct).length,
    answered: r.answers.length,
    not_reached: r.item_ids.length - r.answers.length,
    speed,
    skills,
  };
}
