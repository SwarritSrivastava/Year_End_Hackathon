"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { dashboardApi, type PlanDiff } from "@/lib/api";
import * as M from "@/lib/mastery/client";
import * as T from "@/lib/mastery/scheduled-tests";
import { clearSession, getSession } from "@/lib/session";
import { Wordmark } from "@/components/brand/logo-mark";
import { QuestionCard, type SubmitExtra } from "@/components/diagnostic/question-card";
import { Kbd } from "@/components/diagnostic/diagnostic-intro";
import { DiffView } from "@/components/dashboard/page-bits";
import { ErrorNote, Loading } from "@/components/ui/states";
import { Countdown, SPEED_EXPLAINER, aim, clock, useNow } from "./timers";

type Spec = { test_id: string; title: string; skill_ids: string[] };
type Draft = { choice: number | null; extra: SubmitExtra };
type Phase =
  | { kind: "loading" }
  | { kind: "intro"; record: T.TestRecord | null }
  | { kind: "question"; record: T.TestRecord; question: M.Rendered; shownAt: number; visit: number }
  | { kind: "review"; record: T.TestRecord }
  | { kind: "finishing" }
  | { kind: "result"; result: T.TestResult }
  | { kind: "error"; message: string; retry?: () => void };
type PlanState = { state: "saving" } | { state: "done"; version: number | null; diff: PlanDiff | null } | { state: "error"; message: string };

const draftKey = (sessionId: string) => `lb.test.drafts.${sessionId}`;
type Saved = { drafts: Record<string, Draft>; spent: Record<string, number> };
function readSaved(sessionId: string): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(draftKey(sessionId)) ?? "null");
    if (v && typeof v === "object") return { drafts: v.drafts ?? {}, spent: v.spent ?? {} };
  } catch {
  }
  return { drafts: {}, spent: {} };
}
const writeSaved = (sessionId: string, v: Saved) => {
  try {
    localStorage.setItem(draftKey(sessionId), JSON.stringify(v));
  } catch {
  }
};

const msg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const pct = (x: number) => `${Math.min(99, Math.round(x * 100))}%`;

export function TestFlow() {
  const router = useRouter();
  const [studentId, setStudentId] = useState<string | null>(null);
  const [spec, setSpec] = useState<Spec | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [saved, setSaved] = useState<Saved>({ drafts: {}, spent: {} });
  const [itemSkill, setItemSkill] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const focusTarget = useRef<string | null>(null);
  const savedRef = useRef(saved);
  savedRef.current = saved;

  useEffect(() => {
    if (!focusTarget.current) return;
    const el = document.getElementById(focusTarget.current);
    focusTarget.current = null;
    el?.focus();
  }, [phase]);

  const syncPlan = useCallback(async (id: string, r: T.TestResult) => {
    if (r.record.plan_version !== null) {
      setPlan({ state: "done", version: r.record.plan_version, diff: null });
      return;
    }
    setPlan({ state: "saving" });
    try {
      const u = await dashboardApi.finishTest(id, r.record.session_id);
      await T.markSynced(id, r.record.session_id, u.version);
      setPlan({ state: "done", version: u.version, diff: u.diff });
    } catch (e) {
      setPlan({ state: "error", message: msg(e, "Your answers are saved, but the plan didn't update yet.") });
    }
  }, []);

  const showResult = useCallback(
    async (id: string, testId: string) => {
      setPhase({ kind: "finishing" });
      try {
        const result = await T.testResult(id, testId);
        focusTarget.current = "result-heading";
        setPhase({ kind: "result", result });
        void syncPlan(id, result);
      } catch (e) {
        setPhase({ kind: "error", message: msg(e, "Couldn't work out your result."), retry: () => void showResult(id, testId) });
      }
    },
    [syncPlan],
  );

  const openIds = (r: T.TestRecord) => r.item_ids.filter((q) => !r.answers.some((a) => a.item_id === q));

  const openQuestion = useCallback(async (r: T.TestRecord, qid: string) => {
    try {
      const question = await M.render(qid);
      focusTarget.current = "question-stem";
      setPhase((p) => ({ kind: "question", record: r, question, shownAt: Date.now(), visit: (p.kind === "question" ? p.visit : 0) + 1 }));
    } catch (e) {
      setPhase({ kind: "error", message: msg(e, "Couldn't open that question.") });
    }
  }, []);

  const load = useCallback(
    async (id: string, s: Spec) => {
      setPhase({ kind: "loading" });
      try {
        const { record } = await T.testCurrent(id, s.test_id);
        if (record?.ended_at) return void showResult(id, s.test_id);
        if (!record) return void setPhase({ kind: "intro", record: null });
        const b = await M.bank();
        setItemSkill(Object.fromEntries(record.item_ids.map((q) => [q, b.items[q]?.skill_id ?? record.skill_ids[0]])));
        const sv = readSaved(record.session_id);
        setSaved(sv);
        const open = openIds(record);
        if (!open.length) {
          await T.testEnd(id, s.test_id, "finished");
          return void showResult(id, s.test_id);
        }
        await openQuestion(record, open.find((q) => !sv.drafts[q]) ?? open[0]);
      } catch (e) {
        setPhase({ kind: "error", message: msg(e, "Couldn't open the test."), retry: () => void load(id, s) });
      }
    },
    [showResult, openQuestion],
  );

  useEffect(() => {
    const session = getSession();
    if (!session) {
      router.replace("/login");
      return;
    }
    const q = new URLSearchParams(window.location.search);
    const s: Spec = {
      test_id: q.get("id") ?? "",
      title: q.get("title") ?? "Topic test",
      skill_ids: (q.get("skills") ?? "").split(",").filter(Boolean),
    };
    if (!/^(mt|tt)_[\w+.:-]+$/.test(s.test_id) || !s.skill_ids.length) {
      setPhase({ kind: "error", message: "This test link is incomplete. Open the test from your plan." });
      return;
    }
    setStudentId(session.student_id);
    setSpec(s);
    void M.bank().then((b) => setNames(Object.fromEntries(Object.values(b.skills).map((k) => [k.skill_id, k.name]))));
    void load(session.student_id, s);
  }, [router, load]);

  async function start() {
    if (!studentId || !spec) return;
    setPhase({ kind: "loading" });
    try {
      await T.testStart(studentId, spec);
      await load(studentId, spec);
    } catch (e) {
      setPhase({ kind: "error", message: msg(e, "Couldn't start the test."), retry: () => void start() });
    }
  }

  function bank(next: Saved, r: T.TestRecord): Saved {
    let out = next;
    if (phase.kind === "question") {
      const qid = phase.question.question_id;
      const add = Math.max(0, (Date.now() - phase.shownAt) / 1000);
      out = { ...next, spent: { ...next.spent, [qid]: (next.spent[qid] ?? 0) + add } };
    }
    setSaved(out);
    writeSaved(r.session_id, out);
    return out;
  }

  function goTo(qid: string) {
    if (phase.kind !== "question" && phase.kind !== "review") return;
    const r = phase.record;
    bank(savedRef.current, r);
    void openQuestion(r, qid);
  }

  function goReview() {
    if (phase.kind !== "question") return;
    bank(savedRef.current, phase.record);
    setPhase({ kind: "review", record: phase.record });
  }

  async function submit(choice: number | null, extra: SubmitExtra): Promise<string | null> {
    if (phase.kind !== "question" || !studentId || !spec) return "Session lost. Reload the page.";
    const r = phase.record;
    const qid = phase.question.question_id;
    const skipped = choice === null && extra.response === null;
    const drafts = { ...savedRef.current.drafts };
    if (!skipped) drafts[qid] = { choice, extra };
    const sv = bank({ ...savedRef.current, drafts }, r);
    const open = openIds(r);
    const i = open.indexOf(qid);
    const after = [...open.slice(i + 1), ...open.slice(0, i)].find((q) => !sv.drafts[q]);
    if (after) void openQuestion(r, after);
    else setPhase({ kind: "review", record: r });
    return null;
  }

  async function finish(reason: "finished" | "time_up" | "ended") {
    if (!studentId || !spec) return;
    const r = phase.kind === "question" || phase.kind === "review" ? phase.record : null;
    if (!r) return;
    const sv = bank(savedRef.current, r);
    setConfirming(false);
    setPhase({ kind: "finishing" });
    try {
      for (const qid of openIds(r)) {
        const d = sv.drafts[qid];
        if (!d) continue;
        await T.testAnswer(studentId, spec.test_id, qid, {
          choice: d.choice,
          reason_choice: d.extra.reason_choice,
          response: d.extra.response,
          confidence: d.extra.confidence,
          time_spent_sec: Math.round(sv.spent[qid] ?? 0),
        });
      }
      await T.testEnd(studentId, spec.test_id, reason);
      try {
        localStorage.removeItem(draftKey(r.session_id));
      } catch {
      }
      void showResult(studentId, spec.test_id);
    } catch (e) {
      setPhase({ kind: "error", message: msg(e, "Couldn't submit your test. Your answers are kept on this device."), retry: () => void load(studentId, spec) });
    }
  }

  const running = phase.kind === "question" || phase.kind === "review";
  const now = useNow(running);
  const record = running ? phase.record : null;
  const live = phase.kind === "question" ? Math.max(0, (now - phase.shownAt) / 1000) : 0;
  const spentAll = Object.values(saved.spent).reduce((a, x) => a + x, 0);
  const left = record ? record.limit_sec - record.used_sec - spentAll - live : null;
  const timeUp = useRef(false);
  useEffect(() => {
    if (!running || left === null || left > 0 || timeUp.current) return;
    timeUp.current = true;
    void finish("time_up");
  });

  const exit = () => {
    if (record) bank(savedRef.current, record);
    router.push("/dashboard");
  };

  const sections = record ? record.skill_ids.map((sid) => ({ sid, ids: record.item_ids.filter((q) => (itemSkill[q] ?? record.skill_ids[0]) === sid) })) : [];
  const current = phase.kind === "question" ? phase.question.question_id : null;
  const answeredCount = record ? record.answers.length + openIds(record).filter((q) => saved.drafts[q]).length : 0;
  const numberOf = (qid: string) => (record ? record.item_ids.indexOf(qid) + 1 : 0);
  const sectionOf = (qid: string) => sections.findIndex((x) => x.ids.includes(qid)) + 1;

  return (
    <div className="min-h-dvh">
      <header className="border-b border-rule bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          <Wordmark />
          <div className="flex items-center gap-4 text-[0.9375rem]">
            <button type="button" onClick={exit} className="font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
              {running ? (
                <>
                  Save<span className="hidden sm:inline"> and exit</span>
                </>
              ) : (
                "Back to my plan"
              )}
            </button>
            {!running && (
              <button
                type="button"
                onClick={() => {
                  clearSession();
                  router.replace("/login");
                }}
                className="font-bold underline decoration-rule underline-offset-4 hover:decoration-ink"
              >
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>

      {running && record && left !== null ? (
        <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-5 pb-16 sm:px-8 lg:grid-cols-[17rem_1fr] lg:gap-14 lg:pt-12">
          <aside aria-label="Test progress">
            <p className="font-bold">Topic test</p>
            <p className="mt-1 text-[0.9375rem] text-graphite">
              {answeredCount} of {record.item_ids.length} answered
            </p>
            <Countdown leftSec={left} totalSec={record.limit_sec} />
            <nav aria-label="Questions" className="mt-6 space-y-5">
              {sections.map((sec, si) => (
                <div key={sec.sid}>
                  <p className="text-[0.9375rem] font-bold">
                    {sections.length > 1 ? `Section ${si + 1}: ` : ""}
                    {names[sec.sid] ?? sec.sid}
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {sec.ids.map((qid) => {
                      const graded = record.answers.some((a) => a.item_id === qid);
                      const answered = graded || !!saved.drafts[qid];
                      const here = qid === current;
                      return (
                        <li key={qid}>
                          <button
                            type="button"
                            disabled={graded}
                            onClick={() => goTo(qid)}
                            aria-current={here ? "step" : undefined}
                            aria-label={`Question ${numberOf(qid)}, ${answered ? "answered" : "not answered"}`}
                            className={
                              "size-10 rounded-[8px] border text-[0.9375rem] font-bold tabular-nums " +
                              (here ? "border-accent bg-accent text-white" : answered ? "border-ink bg-ink text-white" : "border-[#e6e6e6] bg-white hover:border-ink")
                            }
                          >
                            {numberOf(qid)}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
            <p className="mt-4 flex gap-4 text-[0.8125rem] text-graphite">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-3 rounded-[3px] bg-ink" /> Answered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-3 rounded-[3px] border border-[#cfcfcf] bg-white" /> Not answered
              </span>
            </p>
            {phase.kind === "question" && (
              <button type="button" onClick={goReview} className="mt-6 h-11 w-full rounded-field border border-ink font-bold hover:bg-chalk">
                Review and submit
              </button>
            )}
          </aside>
          <main className="w-full min-w-0 max-w-[44rem]">
            {phase.kind === "question" ? (
              <>
                <p className="mb-3 text-[0.9375rem] text-graphite">
                  Question {numberOf(phase.question.question_id)} of {record.item_ids.length}
                  {sections.length > 1 ? ` · Section ${sectionOf(phase.question.question_id)}` : ""}
                </p>
                {saved.drafts[phase.question.question_id] && (
                  <p className="mb-4 rounded-[8px] border border-[#e6e6e6] bg-white px-4 py-3 text-[0.9375rem]">
                    You answered this one already. Answer again to change it, or pick another question.
                  </p>
                )}
                <QuestionCard
                  key={`${phase.question.question_id}#${phase.visit}`}
                  question={phase.question}
                  explanation=""
                  feedback={null}
                  onSubmit={submit}
                  onContinue={() => undefined}
                  meta={<span className="font-bold">{names[phase.question.skill_id] ?? record.title}</span>}
                  skipLabel="Skip for now"
                />
              </>
            ) : (
              <section aria-labelledby="review-heading-live">
                <h1 id="review-heading-live" tabIndex={-1} className="text-[1.875rem] leading-tight font-extrabold tracking-tight focus:outline-none">
                  Ready to submit?
                </h1>
                <p className="mt-2 text-graphite">
                  {answeredCount} of {record.item_ids.length} answered.
                  {answeredCount < record.item_ids.length ? " Questions left blank are not counted. Pick a number on the left to go back to any question." : " You can still go back to any question and change your answer."}
                </p>
                {confirming ? (
                  <div className="mt-6 rounded-[8px] border border-[#e6e6e6] bg-white p-5">
                    <p className="font-bold">Submit the test now? You can&apos;t change answers after this.</p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button type="button" onClick={() => void finish("finished")} className="h-11 rounded-field bg-accent px-5 font-bold text-white hover:bg-accent-strong">
                        Yes, submit
                      </button>
                      <button type="button" onClick={() => setConfirming(false)} className="h-11 rounded-field border border-ink px-5 font-bold hover:bg-chalk">
                        Not yet
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirming(true)} className="mt-6 h-12 rounded-field bg-accent px-6 font-bold text-white hover:bg-accent-strong">
                    Submit test
                  </button>
                )}
              </section>
            )}
          </main>
        </div>
      ) : (
        <main className="mx-auto w-full max-w-[48rem] px-4 pt-8 pb-16 sm:px-8 lg:pt-14">
          {phase.kind === "loading" && <Loading label="Getting your test ready…" />}
          {phase.kind === "finishing" && <Loading label="Marking your test…" />}
          {phase.kind === "error" && (
            <div className="space-y-4">
              <ErrorNote message={phase.message} onRetry={phase.retry} />
              <Link href="/dashboard" className="inline-block font-bold underline underline-offset-4">
                Back to my plan
              </Link>
            </div>
          )}
          {phase.kind === "intro" && spec && <Intro spec={spec} names={names} onStart={() => void start()} />}
          {phase.kind === "result" && <Result r={phase.result} names={names} plan={plan} onRetryPlan={() => studentId && void syncPlan(studentId, phase.result)} />}
        </main>
      )}
    </div>
  );
}

function Intro({ spec, names, onStart }: { spec: Spec; names: Record<string, string>; onStart: () => void }) {
  return (
    <section aria-labelledby="intro-heading">
      <p className="font-bold text-accent">Topic test</p>
      <h1 id="intro-heading" tabIndex={-1} className="mt-1 text-[1.875rem] leading-tight font-extrabold tracking-tight focus:outline-none sm:text-[2.125rem]">
        {spec.skill_ids.map((s) => names[s] ?? s).join(" + ") || spec.title}
      </h1>
      <p className="mt-2 max-w-[38rem] text-graphite">You just studied this topic. This short test checks how much of it stuck. Only tests like this one change your skill %, and your plan adjusts to the result.</p>
      <ul className="mt-8 space-y-3">
        <Rule title="Timed.">Up to {T.TEST_MAX_ITEMS} questions and one clock for the whole test.</Rule>
        <Rule title="Move freely.">Skip a question, go back to any question and change your answer until you submit.</Rule>
        <Rule title="Questions you haven&apos;t seen before.">Nothing from your practice sets comes back here.</Rule>
        <Rule title="Results at the end.">You see what was right, concept by concept, in the report after you submit.</Rule>
        <Rule title="Save and exit if you must.">Your answers and the time used stay saved. When time runs out, the test is submitted as it is.</Rule>
      </ul>
      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" onClick={onStart} className="h-12 rounded-field bg-accent px-6 font-bold text-white hover:bg-accent-strong">
          Start the test
        </button>
        <p className="hidden text-[0.9375rem] text-graphite sm:block">
          Keyboard: <Kbd>1</Kbd>–<Kbd>4</Kbd> to choose, then <Kbd>S</Kbd> sure, <Kbd>N</Kbd> not sure or <Kbd>G</Kbd> guessing.
        </p>
      </div>
    </section>
  );
}

function Rule({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-accent" />
      <p>
        <span className="font-bold">{title}</span> <span className="text-graphite">{children}</span>
      </p>
    </li>
  );
}

const SPEED_TEXT = { fast: "Quick", slow: "Slow", normal: "Normal pace" } as const;

function Result({ r, names, plan, onRetryPlan }: { r: T.TestResult; names: Record<string, string>; plan: PlanState | null; onRetryPlan: () => void }) {
  const rec = r.record;
  const used = rec.answers.reduce((a, x) => a + x.time_sec, 0);
  const readable = (id: string) => id.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const allNames: Record<string, string> = {
    ...Object.fromEntries(Object.keys(plan?.state === "done" && plan.diff ? plan.diff.mastery : {}).map((k) => [k, readable(k)])),
    ...names,
  };
  return (
    <article aria-labelledby="result-heading">
      <p className="font-bold text-accent">Topic test result</p>
      <h1 id="result-heading" tabIndex={-1} className="mt-1 text-[1.875rem] leading-tight font-extrabold tracking-tight focus:outline-none sm:text-[2.125rem]">
        {r.correct} of {rec.item_ids.length} right
      </h1>
      <p className="mt-2 text-graphite">
        {rec.title} · {clock(used)} of {clock(rec.limit_sec)} used
        {rec.end_reason === "time_up" ? " · time ran out" : rec.end_reason === "ended" ? " · ended early" : ""}
        {r.not_reached ? ` · ${r.not_reached} left blank (not counted)` : ""}
      </p>

      <section aria-labelledby="skills-heading" className="mt-8">
        <h2 id="skills-heading" className="text-[1.375rem] font-extrabold">
          What it changed
        </h2>
        {r.skills.length === 0 ? (
          <p className="mt-2 text-graphite">This topic&apos;s skill isn&apos;t one of your goal&apos;s tested skills, so only the plan uses these answers.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {r.skills.map((s) => {
              const speedPts = Math.round((s.after - s.without_speed) * 100);
              return (
                <li key={s.skill_id} className="rounded-panel border border-rule bg-surface px-5 py-4">
                  <p className="font-bold">{s.name}</p>
                  <p className="mt-1">
                    Estimate {pct(s.before)} → <span className="font-bold">{pct(s.after)}</span>{" "}
                    <span className="text-graphite">(your goal needs {pct(s.required_level)})</span>
                  </p>
                  <p className="mt-1 text-[0.9375rem] text-graphite">
                    {speedPts === 0
                      ? "Speed made no difference here."
                      : `Speed moved it ${speedPts > 0 ? "up" : "down"} ${Math.abs(speedPts)} point${Math.abs(speedPts) === 1 ? "" : "s"}; without it, ${pct(s.without_speed)}.`}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {r.by_kc.length > 0 && (
        <section aria-labelledby="concepts-heading" className="mt-10">
          <h2 id="concepts-heading" className="text-[1.375rem] font-extrabold">
            Concept by concept
          </h2>
          <ul className="mt-3 divide-y divide-rule rounded-[8px] border border-[#e6e6e6] bg-white">
            {r.by_kc.map((k) => (
              <li key={`${k.skill_id}|${k.kc_id}`} className="flex items-center justify-between gap-4 px-5 py-3">
                <span>{k.name}</span>
                <span className={`tabular-nums font-bold ${k.correct < k.total ? "text-accent" : ""}`}>
                  {k.correct} of {k.total}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(r.sure_wrong > 0 || r.mistakes.length > 0) && (
        <section aria-labelledby="watch-heading" className="mt-10">
          <h2 id="watch-heading" className="text-[1.375rem] font-extrabold">
            What to work on
          </h2>
          <div className="mt-3 space-y-3">
            {r.sure_wrong > 0 && (
              <p className="rounded-[8px] border border-[#e6e6e6] bg-white px-5 py-4">
                You were sure on {r.sure_wrong} {r.sure_wrong === 1 ? "answer" : "answers"} that turned out wrong. These are the ones to look at first:
                being sure and wrong usually means a rule was learnt the wrong way, not just forgotten.
              </p>
            )}
            {r.mistakes.map((mm) => (
              <p key={mm.misconception_id} className="rounded-[8px] border border-[#e6e6e6] bg-white px-5 py-4">
                <span className="font-bold">{mm.text}.</span>{" "}
                <span className="text-graphite">
                  Came up {mm.count === 1 ? "once" : `${mm.count} times`} in this test. Your plan adds a short revision on it.
                </span>
              </p>
            ))}
          </div>
        </section>
      )}

      {r.review.length > 0 && (
        <section aria-labelledby="review-heading" className="mt-10">
          <h2 id="review-heading" className="text-[1.375rem] font-extrabold">
            Review each question
          </h2>
          <ol className="mt-3 space-y-3">
            {r.review.map((a, i) => (
              <li key={a.item_id} className="rounded-[8px] border border-[#e6e6e6] bg-white px-5 py-4">
                <p className="text-[0.9375rem] text-graphite">
                  Question {i + 1} · {a.kc_names.join(", ")}
                </p>
                <p className="mt-1 whitespace-pre-line">{a.stem}</p>
                <p className={`mt-2 font-bold ${a.correct ? "" : "text-accent"}`}>
                  {a.correct ? "Right" : "Not right"}
                  {a.confidence === "sure" && !a.correct ? " · you were sure" : ""}
                  {a.confidence === "guess" && a.correct ? " · a guess" : ""}
                </p>
                {!a.correct && a.mistake_text && <p className="mt-1 text-graphite">Likely slip: {a.mistake_text.charAt(0).toLowerCase() + a.mistake_text.slice(1)}.</p>}
                {a.explanation && <p className="mt-1 text-graphite">{a.explanation}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="answers-heading" className="mt-10">
        <h2 id="answers-heading" className="text-[1.375rem] font-extrabold">
          Time and speed
        </h2>
        <div className="mt-3 overflow-x-auto rounded-panel border border-rule bg-surface">
          <table className="w-full text-left text-[0.9375rem]">
            <thead className="border-b border-rule bg-chalk text-graphite">
              <tr>
                <th scope="col" className="px-4 py-2 font-bold">#</th>
                <th scope="col" className="px-4 py-2 font-bold">Skill</th>
                <th scope="col" className="px-4 py-2 font-bold">Result</th>
                <th scope="col" className="px-4 py-2 font-bold">Time (aim)</th>
                <th scope="col" className="px-4 py-2 font-bold">Speed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {rec.item_ids.map((id, i) => {
                const a = rec.answers[i];
                return (
                  <tr key={id}>
                    <td className="px-4 py-2.5 tabular-nums">{i + 1}</td>
                    <td className="px-4 py-2.5">
                      {a ? (names[a.skill_id] ?? a.skill_id) : <span className="text-graphite">Left blank</span>}
                    </td>
                    <td className="px-4 py-2.5 font-bold">{a ? (a.correct ? "✓ Right" : "✕ Not right") : "–"}</td>
                    <td className="px-4 py-2.5 tabular-nums">{a ? `${clock(a.time_sec)} (${aim(a.expected_sec)})` : "–"}</td>
                    <td className="px-4 py-2.5">
                      {a?.speed ? (
                        <span className={a.speed === "fast" && a.correct ? "font-bold text-good" : a.speed === "slow" ? "font-bold text-accent" : "text-graphite"}>
                          {SPEED_TEXT[a.speed]}
                          {a.speed === "fast" ? (a.correct ? " (+)" : " (no effect: wrong)") : a.speed === "slow" ? " (−)" : ""}
                        </span>
                      ) : (
                        "–"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 rounded-field border border-rule bg-surface px-4 py-3 text-[0.9375rem] text-graphite">
          <span className="font-bold text-ink">How speed counts. </span>
          {SPEED_EXPLAINER}
        </p>
      </section>

      <section aria-labelledby="plan-heading" aria-live="polite" className="mt-10 rounded-panel border border-rule bg-surface p-5">
        <h2 id="plan-heading" className="font-bold">
          Your plan
        </h2>
        {(!plan || plan.state === "saving") && <Loading label="Updating your plan from this test…" />}
        {plan?.state === "error" && <ErrorNote message={plan.message} onRetry={onRetryPlan} />}
        {plan?.state === "done" &&
          (plan.diff ? (
            <>
              <p className="mt-1 text-graphite">New plan version {plan.version}, made from these answers.</p>
              <DiffView diff={plan.diff} skills={allNames} />
            </>
          ) : plan.version !== null ? (
            <p className="mt-1 text-graphite">Your plan was updated from this test (version {plan.version}).</p>
          ) : (
            <p className="mt-1 text-graphite">No plan change from this test.</p>
          ))}
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/dashboard" className="inline-flex h-12 items-center rounded-field bg-accent px-6 font-bold text-white hover:bg-accent-strong">
          Back to today
        </Link>
        <Link href="/dashboard/plan?view=changes" className="inline-flex h-12 items-center rounded-field border border-ink px-5 font-bold hover:bg-chalk">
          See plan changes
        </Link>
      </div>
    </article>
  );
}
