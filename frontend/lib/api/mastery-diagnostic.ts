import { ApiError } from "./types";
import { post } from "./http";
import type {
  AnswerResponse,
  DiagnosticApi,
  DiagnosticProgress,
  DiagnosticResult,
  DiagnosticSession,
  DiagnosticSkill,
  NextResponse,
  PlanStep,
  SkillResult,
  SkillResultStatus,
} from "./diagnostic-types";
import * as M from "@/lib/mastery/client";
import * as E from "@/lib/mastery/engine";
import * as irt from "@/lib/mastery/irt";
import type { EngineState, ReportSkill } from "@/lib/mastery/types";

const pct = (x: number) => `${Math.min(99, Math.round(x * 100))}%`;
const LEVEL_DIFF = (level: number) => (level <= 2 ? "easy" : level === 3 ? "medium" : "hard") as "easy" | "medium" | "hard";

function skills(st: EngineState, priorMastery = true): DiagnosticSkill[] {
  return st.order.map((sid) => {
    const sk = st.skills[sid];
    return {
      skill_id: sid,
      name: sk.name,
      required_level: sk.required_level,
      prior: priorMastery ? irt.phi(sk.prior.mu0) : 0,
      covered: sk.covered,
      prerequisites: st.prereq[sid] ?? [],
    };
  });
}

function progress(st: EngineState, activeSkill: string | null): DiagnosticProgress {
  const d = st.diagnostic;
  const est = Math.min(E.C.DIAG_MAX_ITEMS, d.skills.reduce((a, sid) => {
    const dg = st.skills[sid].diag;
    return a + (dg.stopped ? dg.n : Math.max(dg.n + 1, 3));
  }, 0));
  return {
    answered: d.answered,
    max_items: E.C.DIAG_MAX_ITEMS,
    estimated_total: Math.max(d.answered, est),
    elapsed_sec: Math.round(d.elapsed_sec),
    budget_sec: E.C.DIAG_BUDGET_SEC,
    skills: st.order.map((sid) => {
      const sk = st.skills[sid];
      const dg = sk.diag;
      const resp = sk.responses.filter((r) => r.source === "diagnostic");
      const inferred = dg.state === "inferred_above" || dg.state === "inferred_below";
      return {
        skill_id: sid,
        state: !sk.covered ? "not_covered" : inferred ? "skipped" : dg.stopped ? "done" : activeSkill === sid ? "active" : "pending",
        call: dg.state,
        p_above: irt.roundTo(irt.probAbove(sk.post, sk.bar), 4),
        n_items: resp.length,
        n_correct: resp.filter((r) => r.correct).length,
        mastery: irt.roundTo(irt.phi(irt.mean(sk.post)), 4),
        next_difficulty: null,
        skip_reason: inferred ? `inferred:${sk.inferred[0] ?? ""}` : null,
      };
    }),
  };
}

function session(st: EngineState, activeSkill: string | null, goalId: string): DiagnosticSession {
  return {
    session_id: st.diagnostic.session_id ?? "",
    status: st.diagnostic.status === "finished" ? "finished" : "active",
    goal_id: goalId,
    budget_sec: E.C.DIAG_BUDGET_SEC,
    max_items: E.C.DIAG_MAX_ITEMS,
    skills: skills(st),
    progress: progress(st, activeSkill),
  };
}

const STATUS_OF: Record<ReportSkill["state"], (p: number) => SkillResultStatus> = {
  above_bar: () => "demonstrated",
  inferred_above: () => "likely_met_low_evidence",
  uncertain: (p) => (p >= 0.5 ? "likely_met_low_evidence" : "developing"),
  below_bar: () => "weak",
  inferred_below: () => "skipped",
  not_reached: () => "not_reached",
  not_covered: () => "not_covered",
};

function step(s: ReportSkill, names: Record<string, string>): PlanStep {
  const right = `${s.evidence.tested} tested answer${s.evidence.tested === 1 ? "" : "s"}`;
  switch (s.state) {
    case "above_bar":
      return { skill_id: s.skill_id, name: s.name, action: "skip", why: `${pct(s.p_above)} likely above what this goal needs (${right}). No lessons; the held-out mastery check confirms it.` };
    case "inferred_above":
      return { skill_id: s.skill_id, name: s.name, action: "skip", why: `Not tested: inferred from ${s.inferred_from.map((x) => names[x] ?? x).join(", ")}, which builds on it. Inferred skills can't be marked mastered without the check.` };
    case "uncertain":
      return s.p_above >= 0.5
        ? { skill_id: s.skill_id, name: s.name, action: "practice", why: `Leaning above the bar (${pct(s.p_above)}) but not sure yet. A short practice set continues the test, then the mastery check.` }
        : { skill_id: s.skill_id, name: s.name, action: "practice", why: `Partly there (${pct(s.p_above)} likely above the bar). Targeted practice on the weak parts first.` };
    case "below_bar":
      return { skill_id: s.skill_id, name: s.name, action: "foundation", why: `Below what this goal needs (${right}). Start from the basics, with a prerequisite refresher.` };
    case "inferred_below":
      return { skill_id: s.skill_id, name: s.name, action: "foundation", why: `Not tested: ${s.inferred_from.map((x) => names[x] ?? x).join(", ")} came out weak and this builds on it, so it starts after that.` };
    case "not_reached":
      return { skill_id: s.skill_id, name: s.name, action: "assess", why: "The test ended before this skill. Week 1 opens with a short check." };
    default:
      return { skill_id: s.skill_id, name: s.name, action: "assess", why: "No checked questions for this skill yet, so your own rating gives the estimate. The plan has study topics for it instead of a check." };
  }
}

const STATE_TEXT: Record<ReportSkill["state"], string> = {
  above_bar: "above the goal bar",
  below_bar: "below the goal bar",
  uncertain: "not sure yet",
  inferred_above: "inferred above, not tested",
  inferred_below: "inferred below, not tested",
  not_reached: "not reached",
  not_covered: "not tested",
};

const RANK: Record<PlanStep["action"], number> = { foundation: 0, practice: 1, assess: 2, skip: 3 };

function result(m: NonNullable<Awaited<ReturnType<typeof M.model>>>): DiagnosticResult {
  const rep = E.diagnosticReport(m.state, m.bank);
  const names = Object.fromEntries(rep.skills.map((s) => [s.skill_id, s.name]));
  const claims = m.store.claims;
  const bare = E.replay(m.state.student_id, m.store.goal, {}, m.bank, m.store.events);
  const out: SkillResult[] = rep.skills.map((s) => {
    const sk = m.state.skills[s.skill_id];
    const tested = sk.responses.filter((r) => r.source === "diagnostic");
    const claimed = claims[s.skill_id] ?? null;
    const b = bare.skills[s.skill_id];
    const testOnly = b ? irt.phi(irt.mean(b.post)) : s.mastery;
    const strongButBelow = claimed !== null && claimed >= 0.75 && tested.length >= 2 && b !== undefined && irt.probAbove(b.post, b.bar) < 0.5;
    const raw = claimed !== null && tested.length ? claimed - testOnly : null;
    const diff = raw === null ? null : strongButBelow ? Math.max(raw, 0.25) : raw;
    const pre = s.inferred_from[0];
    return {
      skill_id: s.skill_id,
      name: s.name,
      required_level: s.required_level,
      prior: irt.roundTo(irt.phi(sk.prior.mu0), 4),
      mastery: s.mastery,
      confidence: irt.roundTo(1 - s.se, 4),
      status: STATUS_OF[s.state](s.p_above),
      n_items: tested.length,
      n_correct: tested.filter((r) => r.correct).length,
      claimed,
      claim_vs_test: diff === null ? null : diff >= 0.25 ? "higher" : diff <= -0.25 ? "lower" : "matches",
      skip_reason: s.state === "inferred_below" && pre ? `foundation_weak:${pre}` : null,
      state: s.state,
      p_above: s.p_above,
      theta: s.theta,
      se: s.se,
      bar: s.bar,
      inferred_from: s.inferred_from,
      misconceptions: s.misconceptions,
      evidence: s.evidence,
    };
  });
  const order = rep.skills.map((s) => s.skill_id);
  const plan = rep.skills.map((s) => step(s, names)).sort((a, b) => RANK[a.action] - RANK[b.action] || order.indexOf(a.skill_id) - order.indexOf(b.skill_id));
  const beforeAction = (sid: string): PlanStep["action"] => {
    const sk = m.state.skills[sid];
    const p0 = irt.phi(sk.prior.mu0);
    return p0 >= sk.required_level ? "skip" : sk.required_level - p0 > 0.3 ? "foundation" : "practice";
  };
  const plan_changes = rep.skills
    .filter((s) => s.items_used > 0 || s.state.startsWith("inferred"))
    .map((s) => ({ skill_id: s.skill_id, name: s.name, before: beforeAction(s.skill_id), after: plan.find((p) => p.skill_id === s.skill_id)!.action }))
    .filter((c) => c.before !== c.after);
  const readiness = (rows: { m: number; req: number }[]) => (rows.length ? irt.roundTo(rows.reduce((a, r) => a + Math.min(1, r.req ? r.m / r.req : 1), 0) / rows.length, 4) : 0);
  const flags: DiagnosticResult["alignment_flags"] = [];
  for (const s of out) {
    if (s.claimed !== null && s.n_items >= 2 && s.claim_vs_test === "higher") {
      flags.push({ type: "claim_vs_evidence", skill_id: s.skill_id, message: `Self-rated ${pct(s.claimed)} but the test puts ${s.name} at ${pct(s.mastery)}.` });
    }
    if (s.state === "below_bar") flags.push({ type: "critical_gap", skill_id: s.skill_id, message: `${s.name} is central to this goal and below the bar.` });
  }
  const ready = readiness(out.map((s) => ({ m: s.mastery, req: s.required_level })));
  const speed: NonNullable<DiagnosticResult["speed"]> = { fast: 0, slow: 0, normal: 0, per_skill: [] };
  for (const sid of m.state.order) {
    const sk = m.state.skills[sid];
    const rs = sk.responses.filter((r) => r.source === "diagnostic" && r.session_id === rep.session_id && r.speed);
    for (const r of rs) speed[r.speed!] += 1;
    const fast = rs.filter((r) => r.speed === "fast").length;
    const slow = rs.filter((r) => r.speed === "slow").length;
    if (fast || slow) speed.per_skill.push({ skill_id: sid, name: sk.name, fast, slow });
  }
  return {
    session_id: rep.session_id ?? "",
    goal_id: m.store.goal_id,
    goal_name: m.store.goal_name,
    answered: rep.answered,
    elapsed_sec: rep.elapsed_sec,
    stop_reason: rep.stop_reason ?? "all_skills_decided",
    readiness_before: readiness(out.map((s) => ({ m: s.prior, req: s.required_level }))),
    readiness_after: ready,
    skills: out,
    plan_start: plan,
    plan_changes,
    alignment_flags: flags,
    calibration: rep.calibration,
    speed,
  };
}

type Synced = { readiness_before: number | null; readiness_after: number };
const completed = new Map<string, Promise<Synced>>();

async function withPlanReadiness(studentId: string, r: DiagnosticResult): Promise<DiagnosticResult> {
  const k = `${studentId}:${r.session_id}`;
  let p = completed.get(k);
  if (!p) {
    p = post<Synced>("/me/diagnostic/complete", {
      session_id: r.session_id,
      mastery: r.skills.map(({ skill_id, state, p_above, mastery, theta, se }) => ({ skill_id, state, p_above, mastery, theta, se })),
    });
    completed.set(k, p);
    p.catch(() => completed.delete(k));
  }
  const s = await p;
  return { ...r, readiness_before: s.readiness_before ?? r.readiness_before, readiness_after: s.readiness_after };
}

const focusKey = (id: string) => `lb.diag.focus.${id}`;
const getFocus = (id: string) => (typeof window === "undefined" ? null : window.localStorage.getItem(focusKey(id)));
const setFocus = (id: string, sid: string | null) => {
  if (typeof window === "undefined") return;
  if (sid) window.localStorage.setItem(focusKey(id), sid);
  else window.localStorage.removeItem(focusKey(id));
};

export const masteryDiagnosticApi: DiagnosticApi = {
  async startSession(studentId) {
    const m = await M.diagnosticStart(studentId);
    if (m.state.diagnostic.answered === 0) setFocus(studentId, null);
    const nx = E.diagnosticNext(m.state, m.bank);
    return session(m.state, nx.status === "question" ? nx.skill_id : null, m.store.goal_id);
  },

  async next(studentId, sessionId): Promise<NextResponse> {
    const { m, nx } = await M.diagnosticNext(studentId, getFocus(studentId));
    if (m.state.diagnostic.session_id !== sessionId) throw new ApiError(404, "This test session has ended. Start it again from the beginning.");
    if (nx.status === "stop") {
      return { status: "stop", stop_reason: (["all_skills_decided", "item_cap", "time_budget"].includes(nx.stop_reason) ? nx.stop_reason : "all_skills_decided") as "all_skills_decided", progress: progress(m.state, null) };
    }
    const it = m.bank.items[nx.item_id];
    return {
      status: "question",
      question: {
        question_id: it.item_id,
        skill_id: it.skill_id,
        topic_id: it.kc_ids[0] ?? null,
        difficulty: LEVEL_DIFF(it.level),
        type: "mcq",
        expected_time_sec: it.expected_time_sec,
        level: it.level,
        level_name: it.level_name,
        kc_ids: it.kc_ids,
        format: it.format,
        transfer: it.transfer,
      },
      reason_codes: nx.reason_codes,
      explanation: nx.why,
      progress: progress(m.state, nx.skill_id),
    };
  },

  async jump(studentId, sessionId, skillId) {
    setFocus(studentId, skillId);
    return masteryDiagnosticApi.next(studentId, sessionId);
  },

  async getQuestion(questionId) {
    return M.render(questionId);
  },

  async answer({ student_id, question_id, choice, reason_choice, response, confidence, time_spent_sec }): Promise<AnswerResponse> {
    const before = (await M.model(student_id))!;
    const asked = before.bank.items[question_id];
    const { grade, m, nx } = await M.diagnosticAnswer(student_id, question_id, { choice, reason_choice, response, confidence, time_spent_sec }, getFocus(student_id));
    let change: AnswerResponse["difficulty_change"] = "end";
    if (nx.status === "question") {
      const nextItem = m.bank.items[nx.item_id];
      change = nextItem.skill_id !== asked.skill_id ? "new_skill" : nextItem.level > asked.level ? "up" : nextItem.level < asked.level ? "down" : "same";
    }
    return { correct: grade.correct, difficulty_change: change, progress: progress(m.state, nx.status === "question" ? nx.skill_id : null) };
  },

  async getResult(studentId) {
    const m = await M.model(studentId);
    if (!m || m.state.diagnostic.status !== "finished") throw new ApiError(409, "The test isn't finished yet.");
    return withPlanReadiness(studentId, result(m));
  },

  async getSummary(studentId) {
    const m = await M.model(studentId);
    if (!m) throw new ApiError(409, "No result yet.");
    const r = await withPlanReadiness(studentId, result(m)).catch(() => result(m));
    return post("/me/diagnostic/summary", {
      goal_name: r.goal_name,
      readiness_before: r.readiness_before,
      readiness_after: r.readiness_after,
      skills: r.skills.map(({ name, state, status, mastery, required_level, n_items, n_correct }) => ({ name, status: state ? STATE_TEXT[state] : status, mastery, required_level, n_items, n_correct })),
      plan_start: r.plan_start.map(({ name, action, why }) => ({ name, action, why })),
    });
  },

};
