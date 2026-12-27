"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, dashboardApi, type PlanDiff } from "@/lib/api";
import * as M from "@/lib/mastery/client";
import type { CheckDecision, NextPractice, SkillSummary } from "@/lib/mastery/types";
import { QuestionCard, type SubmitExtra } from "@/components/diagnostic/question-card";
import { describeResponse, isTyped } from "@/components/diagnostic/answer-inputs";
import type { AnswerValue } from "@/lib/api";
import { clock } from "@/components/tests/timers";
import { EstimateBar, KcBars, MasteryDecisionCard, MisconceptionCards, StatusChip } from "@/components/mastery/skill-card";
import { pillDark, pillOutline, studioCard } from "@/components/studio/styles";
import { ErrorNote, Loading } from "@/components/ui/states";
import { useDashboard, useScreenContext } from "./context";
import { DiffView, PageHeader, PageSkeleton } from "./page-bits";
import { PrismFeedback } from "./prism-feedback";
import { ExplainInMyLanguage } from "./explain-in-language";
import { practiceTranslationText } from "@/lib/content/practice-translation";

const LETTERS = ["A", "B", "C", "D", "E"];
const pct = (x: number) => `${Math.min(99, Math.round(x * 100))}%`;
const msg = (e: unknown, f: string) => (e instanceof ApiError || e instanceof Error ? e.message || f : f);

type Sum = M.Summaries;
type Item = { question: M.Rendered; nx: Extract<NextPractice, { status: "question" }>; shownAt: number };
type Answered = {
  choice: number | null;
  reason: number | null;
  response: AnswerValue | null;
  skipped: boolean;
  grade: M.Grade;
  attemptId: string | null;
  before: SkillSummary;
  after: SkillSummary;
  becameReady: boolean;
};
type PlanUpdate = { state: "saving" } | { state: "done"; diff: PlanDiff | null } | { state: "error"; message: string };

export function PracticeScreen() {
  const { studentId } = useDashboard();
  const [sum, setSum] = useState<Sum | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skill, setSkill] = useState<string | null>(null);
  const [mode, setMode] = useState<"practice" | "check">("practice");

  const firstLoad = useRef(true);
  const refresh = useCallback(async () => {
    let first = firstLoad.current;
    firstLoad.current = false;
    try {
      const s = await M.summaries(studentId);
      if (!s) throw new Error("Set up your profile first.");
      setSum(s);
      setError(null);
      if (!s.active_check && first) {
        first = false;
        const q = new URLSearchParams(window.location.search);
        const want = q.get("skill");
        if (want && s.skills.some((k) => k.skill_id === want && k.covered)) {
          setSkill(want);
          if (q.get("mode") === "check") setMode("check");
        }
      }
      if (s.active_check) {
        setSkill(s.active_check.skill_id);
        setMode("check");
      }
      return s;
    } catch (e) {
      setError(msg(e, "Couldn't load your skills."));
      return null;
    }
  }, [studentId]);

  useEffect(() => {
    void refresh().then((s) => {
      if (!s) return;
      const open = s.skills.filter((k) => k.covered && k.status !== "mastered");
      const first = [...open].sort((a, b) => a.p_above - b.p_above)[0] ?? s.skills.find((k) => k.covered);
      setSkill((cur) => cur ?? first?.skill_id ?? null);
    });
  }, [refresh]);

  if (error) return <ErrorNote message={error} onRetry={() => void refresh()} />;
  if (!sum || !skill) return <PageSkeleton title="Practice" />;
  const current = sum.skills.find((s) => s.skill_id === skill)!;
  const covered = sum.skills.filter((s) => s.covered);

  if (!covered.length) {
    return (
      <div>
        <PageHeader title="Practice" />
        <p className="mt-6 rounded-panel border border-dashed border-rule px-5 py-6 text-graphite">There are no checked practice questions for your goal&apos;s skills yet.</p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={mode === "check" ? "Mastery check" : "Practice"}
        subtitle={
          mode === "check"
            ? "Questions you have never seen, no hints and no Ask Manabi help. Only this check can mark a skill mastered."
            : "Questions on the parts of a skill you haven't got yet. Hints are on. Not graded."
        }
      />
      {mode === "practice" && (
        <div className="mt-6">
          <label htmlFor="skill" className="font-bold">
            Skill
          </label>
          <select
            id="skill"
            value={skill}
            onChange={(e) => setSkill(e.target.value)}
            className="mt-1 block h-11 w-full max-w-md rounded-field border border-rule bg-surface px-3"
          >
            {covered.map((s) => (
              <option key={s.skill_id} value={s.skill_id}>
                {s.name}{s.status === "mastered" ? " (mastered)" : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {mode === "practice" ? (
        <PracticeRun key={skill} skill={current} onChange={refresh} onStartCheck={() => setMode("check")} />
      ) : (
        <CheckRun key={`check-${skill}`} skill={current} onDone={refresh} onBack={() => setMode("practice")} />
      )}
    </div>
  );
}

function PracticeRun({ skill, onChange, onStartCheck }: { skill: M.SkillView; onChange: () => Promise<Sum | null>; onStartCheck: () => void }) {
  const { studentId, data, setPlan, openChat } = useDashboard();
  const [item, setItem] = useState<Item | null>(null);
  const [none, setNone] = useState<string | null>(null);
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [hint, setHint] = useState(false);
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlanUpdate] = useState<PlanUpdate | null>(null);
  const live = answered?.after ?? skill;

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await M.practiceNext(studentId, skill.skill_id);
      if (r.nx.status !== "question" || !r.question) {
        setNone("No practice questions for this skill yet.");
        return;
      }
      setItem({ question: r.question, nx: r.nx, shownAt: Date.now() });
      setAnswered(null);
      setHint(false);
    } catch (e) {
      setError(msg(e, "Couldn't load the next question."));
    }
  }, [studentId, skill.skill_id]);

  useEffect(() => {
    void load();
  }, [load]);

  useScreenContext({
    screen: "the Practice screen",
    facts: [
      `practising: ${skill.name} (estimate ${pct(live.mastery)}, goal needs ${pct(live.required_level)}, ${pct(live.p_above)} likely above the bar)`,
      `parts of the skill: ${live.kcs.map((k) => `${k.name} ${pct(k.p_learned)}`).join("; ")}`,
      live.misconceptions.length ? `patterns to fix: ${live.misconceptions.map((m) => m.text).join("; ")}` : "",
      item
        ? `current question (${item.nx.why}): ${item.question.stem}${item.question.code ? `\n${item.question.code}` : ""}` +
          (item.question.options.length ? `\noptions: ${item.question.options.map((o, k) => `${LETTERS[k]}) ${o}`).join("; ")}` : "") +
          (item.question.steps ? `\nsteps to order: ${item.question.steps.join("; ")}` : "") +
          (isTyped(item.question) ? `\nformat: ${item.question.format.replace("_", " ")}` : "")
        : "",
      answered
        ? `student answered ${
            answered.skipped ? "I don't know" : isTyped(item!.question) ? `"${describeResponse(item!.question, answered.response)}"` : LETTERS[answered.choice!]
          }, ${answered.grade.correct ? "right" : "wrong"}`
        : "not answered yet",
    ]
      .filter(Boolean)
      .join("\n"),
    suggestions: answered
      ? ["Explain why that answer is right", "Give me a similar question to try", "What should I revise for this part?"]
      : ["Give me a hint without the answer", "What concept is this question testing?", `Why practise ${skill.name} now?`],
  });

  async function submit(choice: number | null, extra: SubmitExtra): Promise<string | null> {
    if (!item) return null;
    try {
      const r = await M.practiceAnswer(studentId, skill.skill_id, item.question.question_id, {
        choice,
        reason_choice: extra.reason_choice,
        response: extra.response,
        confidence: extra.confidence,
        hint,
        time_spent_sec: Math.round((Date.now() - item.shownAt) / 1000),
      });
      setAnswered({ choice, reason: extra.reason_choice, response: extra.response, skipped: choice === null && extra.response === null, attemptId: r.grade.attempt_id ?? null, ...r });
      setCount((c) => c + 1);
      void onChange();
      return null;
    } catch (e) {
      return msg(e, "Your answer wasn't saved. Try again.");
    }
  }

  async function updatePlan() {
    setPlanUpdate({ state: "saving" });
    try {
      const r = await dashboardApi.finishPractice(studentId);
      if (r.version !== null) setPlan(await dashboardApi.getPlan(studentId));
      setPlanUpdate({ state: "done", diff: r.diff });
    } catch (e) {
      setPlanUpdate({ state: "error", message: msg(e, "Your answers are saved, but the plan didn't update yet.") });
    }
  }

  const canCheck = skill.can_check;
  const questionText = item && !answered ? practiceTranslationText(item.question) : "";

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        {error && <ErrorNote message={error} onRetry={() => void load()} />}
        {none && <p className="rounded-panel border border-dashed border-rule px-5 py-6 text-graphite">{none}</p>}
        {!item && !error && !none && <Loading label="Picking a question for you…" />}
        {item && (
          <div className={studioCard + " p-5 sm:p-7"}>
            <QuestionCard
              key={`${item.question.question_id}-${count}`}
              question={item.question}
              explanation={item.nx.why}
              feedback={
                answered
                  ? {
                      choice: answered.choice,
                      reason: answered.reason,
                      skipped: answered.skipped,
                      revealed: { answer_set: answered.grade.answer_set, answer_order: answered.grade.answer_order, blanks_ok: answered.grade.blanks_ok },
                    }
                  : null
              }
              onSubmit={submit}
              onContinue={() => void load()}
              meta={
                <span className="text-graphite">
                  {item.nx.mode === "repair" ? "Fixing a pattern" : "Practice"} · <span className="font-bold text-ink">{skill.name}</span> ·{" "}
                  {item.nx.repeat ? `repeat (all ${item.nx.pool_size} questions seen)` : `new question ${item.nx.seen + 1} of ${item.nx.pool_size}`}
                </span>
              }
              extra={questionText || item.question.hint ? (
                <div className="space-y-3">
                  {questionText && <ExplainInMyLanguage studentId={studentId} text={questionText} translateOnly />}
                  {item.question.hint ? (
                    hint ? (
                      <p className="rounded-field bg-chalk px-4 py-2.5">
                        <span className="font-bold">Hint:</span> {item.question.hint} <span className="text-graphite">(a right answer after a hint counts as half evidence)</span>
                      </p>
                    ) : (
                      <button type="button" onClick={() => setHint(true)} className="font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
                        Show a hint
                      </button>
                    )
                  ) : null}
                </div>
              ) : null}
              feedbackView={
                answered ? (
                  <PracticeFeedback
                    a={answered}
                    q={item.question}
                    onNext={() => void load()}
                    onExplain={() => openChat("Explain why the right answer is right and why my answer was tempting, step by step.")}
                    onCheck={answered.becameReady ? onStartCheck : undefined}
                  />
                ) : null
              }
            />
          </div>
        )}

        <div className={studioCard + " mt-6 p-5"}>
          <h2 className="text-headline-sm">Done practising?</h2>
          <p className="mt-1 text-[0.9375rem] text-graphite">
            {count ? `${count} answer${count === 1 ? "" : "s"} this session.` : "Answer a few questions first."}
          </p>
          <div className="mt-3" aria-live="polite">
            {plan?.state === "saving" && <Loading label="Updating your plan…" />}
            {plan?.state === "error" && <ErrorNote message={plan.message} />}
            {plan?.state === "done" && (plan.diff ? <DiffView diff={plan.diff} skills={data.skills} /> : <p className="text-graphite">No new answers to add.</p>)}
          </div>
          <button type="button" disabled={!count || plan?.state === "saving"} onClick={() => void updatePlan()} className={pillOutline + " mt-3"}>
            Finish practice
          </button>
        </div>
      </div>

      <aside className="space-y-4" aria-label={`${skill.name} progress`}>
        <section className={studioCard + " p-5"}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-headline-sm">{skill.name}</h2>
            <StatusChip status={live.status} />
          </div>
          <EstimateBar s={live} />
          <p className="mt-2 text-[0.875rem] text-graphite">
            Estimate {pct(live.mastery)} · goal needs {pct(live.required_level)} · {pct(live.p_above)} likely above
          </p>
          <h3 className="mt-4 text-[0.9375rem] font-bold">Parts of this skill</h3>
          <KcBars kcs={live.kcs} />
          <MisconceptionCards items={live.misconceptions} />
          {skill.signals.length > 0 && (
            <ul className="mt-3 space-y-1 text-[0.875rem]">
              {skill.signals.map((s, i) => (
                <li key={i} className="rounded-field bg-chalk px-3 py-1.5">
                  <span className="font-bold">{s.text}.</span> <span className="text-graphite">Plan adapts: {s.action}.</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-card bg-sage-container p-5">
          <h2 className="text-headline-sm">Mastery check</h2>
          {skill.status === "mastered" ? (
            <p className="mt-1 text-graphite">Done: this skill is mastered.</p>
          ) : canCheck.ok ? (
            <>
              <p className="mt-1 text-[0.9375rem] text-graphite">
                {canCheck.round && canCheck.round > 1 ? canCheck.reason : "Unlocked. 6–12 questions you have never seen; no hints. Four conditions must all hold."}
              </p>
              <button type="button" onClick={onStartCheck} className={pillDark + " mt-3"}>
                {canCheck.round && canCheck.round > 1 ? "Take the second round" : "Start the mastery check"}
              </button>
            </>
          ) : (
            <p className="mt-1 text-[0.9375rem] text-graphite">Locked. {canCheck.reason}</p>
          )}
          {skill.last_check && skill.status !== "mastered" && (
            <p className="mt-2 text-[0.875rem] text-graphite">Last check: {skill.last_check.outcome.replace("_", " ")}. {skill.last_check.reasons[0] ?? ""}</p>
          )}
        </section>
      </aside>
    </div>
  );
}

function PracticeFeedback({ a, q, onNext, onExplain, onCheck }: { a: Answered; q: M.Rendered; onNext: () => void; onExplain: () => void; onCheck?: () => void }) {
  const { studentId } = useDashboard();
  const g = a.grade;
  const explainText = [...new Set([g.feedback, g.explanation].filter(Boolean))].join("\n\n");
  const moved = a.after.kcs
    .map((k) => ({ k, before: a.before.kcs.find((b) => b.kc_id === k.kc_id)?.p_learned ?? 0 }))
    .filter(({ k, before }) => Math.abs(k.p_learned - before) >= 0.005);
  return (
    <div className={studioCard + " mt-6 p-5"} aria-live="polite">
      <h2 id="feedback-heading" tabIndex={-1} className="text-headline focus:outline-none">
        {a.skipped ? "Noted." : g.correct ? (g.score !== undefined && g.score < 1 ? "Right, mostly." : "Right.") : g.score && g.score > 0 ? "Partly right." : "Not this one."}
      </h2>
      {g.rubric && (
        <div className="mt-3">
          <p className="font-bold">
            Your explanation covered {g.rubric.filter((r) => r.met).length} of {g.rubric.length} points
            <span className="font-normal text-graphite">{g.graded_by === "keywords+llm" ? " (checked by keywords and Manabi)" : " (checked by keywords)"}</span>
          </p>
          <ul className="mt-1.5 space-y-1">
            {g.rubric.map((r, i) => (
              <li key={i} className="flex items-start gap-2 text-[0.9375rem]">
                <span aria-hidden className={"mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[0.75rem] " + (r.met ? "bg-good text-white" : "border border-graphite text-graphite")}>
                  {r.met ? "✓" : "–"}
                </span>
                <span>
                  <span className="sr-only">{r.met ? "Covered: " : "Missing: "}</span>
                  {r.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!g.correct && g.answer_text && (
        <p className="mt-2">
          {g.rubric ? "A model answer: " : "The answer: "}
          <span className={g.rubric ? "" : "font-bold"}>{g.answer_text}</span>
        </p>
      )}
      {g.correct && g.rubric && g.answer_text && <p className="mt-2 text-graphite">A model answer, to compare: {g.answer_text}</p>}
      {!g.correct && typeof g.answer === "number" && (
        <p className="mt-2">
          The answer is {LETTERS[g.answer]}
          {g.reason_answer !== undefined && q.reason_options ? `, because: ${q.reason_options[g.reason_answer]}` : ""}.
        </p>
      )}
      {g.feedback && <p className="mt-2">{g.feedback}</p>}
      {g.prism_feedback && a.attemptId && <PrismFeedback questionId={q.question_id} attemptId={a.attemptId} />}
      {!g.correct && g.explanation && g.feedback !== g.explanation && <p className="mt-2 text-graphite">Worked through: {g.explanation}</p>}
      {explainText && (
        <div className="mt-3">
          <ExplainInMyLanguage studentId={studentId} text={explainText} />
        </div>
      )}
      {moved.length > 0 && (
        <p className="mt-3 text-[0.9375rem] text-graphite">
          {moved.map(({ k, before }) => `${k.name}: ${pct(before)} → ${pct(k.p_learned)}`).join(" · ")}
        </p>
      )}
      {a.becameReady && (
        <p className="mt-3 rounded-field border-l-4 border-good bg-chalk px-4 py-2.5 font-bold">Every part of this skill is now learned. The mastery check is unlocked.</p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button type="button" onClick={onNext} className={pillDark}>
          Next question
        </button>
        {onCheck && (
          <button type="button" onClick={onCheck} className={pillOutline}>
            Start the mastery check
          </button>
        )}
        <button type="button" onClick={onExplain} className="font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
          Ask Manabi to explain
        </button>
      </div>
    </div>
  );
}

const CHECK_LIMIT_SEC = 15 * 60;

type CheckPhase =
  | { kind: "loading" }
  | { kind: "question"; question: M.Rendered; why: string; shownAt: number; n: number }
  | { kind: "finishing" }
  | { kind: "done"; decision: CheckDecision; certifiedBy: "server" | "browser" }
  | { kind: "error"; message: string };

function CheckRun({ skill, onDone, onBack }: { skill: M.SkillView; onDone: () => Promise<Sum | null>; onBack: () => void }) {
  const { studentId, data, setPlan } = useDashboard();
  const [phase, setPhase] = useState<CheckPhase>({ kind: "loading" });
  const [plan, setPlanUpdate] = useState<PlanUpdate | null>(null);
  const started = useRef(Date.now());
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useScreenContext({
    screen: "the Mastery check (a proctored test)",
    facts: `The student is taking the held-out mastery check for ${skill.name}. Do not help with the questions, give hints or reveal answers until the check is finished; say that help is paused during the check.`,
    suggestions: ["How does the mastery check decide?", "What happens if I don't pass?"],
  });

  const next = useCallback(async () => {
    setPhase({ kind: "loading" });
    try {
      await M.checkStart(studentId, skill.skill_id);
      const r = await M.checkNext(studentId);
      if (r.nx.status === "question" && r.question) {
        setPhase({ kind: "question", question: r.question, why: r.nx.why, shownAt: Date.now(), n: (r.m.state.active_check?.responses.length ?? 0) + 1 });
        return;
      }
      await finishCheck();
    } catch (e) {
      setPhase({ kind: "error", message: msg(e, "Couldn't continue the check.") });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, skill.skill_id, onDone, setPlan]);

  async function finishCheck() {
    setPhase({ kind: "finishing" });
    const fin = await M.checkFinish(studentId);
    setPhase({ kind: "done", ...fin });
    await onDone();
    setPlanUpdate({ state: "saving" });
    try {
      const u = await dashboardApi.finishPractice(studentId);
      if (u.version !== null) setPlan(await dashboardApi.getPlan(studentId));
      setPlanUpdate({ state: "done", diff: u.diff });
    } catch (e) {
      setPlanUpdate({ state: "error", message: msg(e, "The result is saved, but the plan didn't update yet.") });
    }
  }

  const timeUp = useRef(false);
  useEffect(() => {
    if (phase.kind !== "question" || timeUp.current || (now - started.current) / 1000 < CHECK_LIMIT_SEC) return;
    timeUp.current = true;
    void finishCheck().catch((e) => setPhase({ kind: "error", message: msg(e, "Couldn't finish the check.") }));
  });

  useEffect(() => {
    void next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(q: M.Rendered, shownAt: number, choice: number | null, extra: SubmitExtra): Promise<string | null> {
    try {
      await M.checkAnswer(studentId, q.question_id, {
        choice,
        reason_choice: extra.reason_choice,
        response: extra.response,
        confidence: extra.confidence,
        time_spent_sec: Math.round((Date.now() - shownAt) / 1000),
      });
      void next();
      return null;
    } catch (e) {
      return msg(e, "Your answer wasn't saved. Try again.");
    }
  }

  const elapsed = Math.max(0, Math.round((now - started.current) / 1000));
  const left = CHECK_LIMIT_SEC - elapsed;

  return (
    <div className="mt-6 max-w-3xl">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-field border border-rule bg-surface px-4 py-2.5 text-[0.9375rem]">
        <span className="font-bold">{skill.name}</span>
        <span className="text-graphite">Held-out questions · no hints · no chat help</span>
        <span role="timer" className={"ml-auto font-mono font-bold tabular-nums " + (left <= 60 ? "text-danger" : "text-ink")} aria-label={`Time left: ${Math.floor(Math.max(0, left) / 60)} minutes`}>
          {clock(left)} left
        </span>
      </div>
      <div className="mt-6">
        {phase.kind === "loading" && <Loading label="Picking the next question…" />}
        {phase.kind === "finishing" && <Loading label="Checking the four conditions…" />}
        {phase.kind === "error" && (
          <div className="space-y-3">
            <ErrorNote message={phase.message} onRetry={() => void next()} />
            <button type="button" onClick={onBack} className="font-bold underline underline-offset-4">
              Back to practice
            </button>
          </div>
        )}
        {phase.kind === "question" && (
          <div className={studioCard + " p-5 sm:p-7"}>
            <QuestionCard
              key={phase.question.question_id}
              question={phase.question}
              explanation={phase.why}
              feedback={null}
              skipLabel="Skip (counts as wrong)"
              onSubmit={(c, x) => submit(phase.question, phase.shownAt, c, x)}
              onContinue={() => void next()}
              meta={<span className="text-graphite">Question {phase.n} · adaptive, 6 to 12 questions</span>}
            />
          </div>
        )}
        {phase.kind === "done" && (
          <div className="space-y-5">
            <MasteryDecisionCard decision={phase.decision} certifiedBy={phase.certifiedBy} />
            <div aria-live="polite" className={studioCard + " p-5"}>
              <h2 className="text-headline-sm">Your plan</h2>
              {plan?.state === "saving" && <Loading label="Updating your plan…" />}
              {plan?.state === "error" && <ErrorNote message={plan.message} />}
              {plan?.state === "done" && (plan.diff ? <DiffView diff={plan.diff} skills={data.skills} /> : <p className="text-graphite">No plan change from this check.</p>)}
            </div>
            <button type="button" onClick={onBack} className={pillDark}>
              {phase.decision.outcome === "mastered" ? "Back to practice" : phase.decision.outcome === "almost" ? "Back (second round is ready)" : "Back to practice on what's missing"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
