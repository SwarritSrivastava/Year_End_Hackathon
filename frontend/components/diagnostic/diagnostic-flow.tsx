"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ApiError,
  diagnosticApi,
  type AnswerResponse,
  type DiagnosticProgress,
  type DiagnosticResult,
  type DiagnosticSession,
  type RenderedQuestion,
} from "@/lib/api";
import { diagnosticTimeUp } from "@/lib/mastery/client";
import { Countdown, clock, useNow } from "@/components/tests/timers";
import { clearSession, getSession } from "@/lib/session";
import { Loading, ErrorNote } from "@/components/ui/states";
import { DiagnosticShell } from "./diagnostic-shell";
import { DiagnosticIntro } from "./diagnostic-intro";
import { QuestionCard, type SubmitExtra } from "./question-card";
import { ResultView } from "./result-view";

type Phase =
  | { kind: "starting" }
  | { kind: "start_error"; message: string; needsProfile: boolean }
  | { kind: "intro" }
  | { kind: "loading_question" }
  | { kind: "question"; question: RenderedQuestion; explanation: string; shownAt: number }
  | { kind: "feedback"; question: RenderedQuestion; choice: number | null; reason: number | null; skipped: boolean; answer: AnswerResponse }
  | { kind: "review"; question: RenderedQuestion; choice: number | null; reason: number | null; skipped: boolean; shownAt: number }
  | { kind: "question_error"; message: string }
  | { kind: "finishing" }
  | { kind: "result"; result: DiagnosticResult }
  | { kind: "result_error"; message: string };

const msg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

type Clock = { total: number; q: Record<string, number> };
const clockKey = (sid: string) => `lb.diag.clock.${sid}`;
function readClock(sid: string): Clock {
  try {
    const c = JSON.parse(localStorage.getItem(clockKey(sid)) || "null") as Clock | null;
    if (c && typeof c.total === "number" && c.q) return c;
  } catch {}
  return { total: 0, q: {} };
}
function addTime(sid: string, qid: string, sec: number): Clock {
  const c = readClock(sid);
  const add = Math.max(0, sec);
  c.total += add;
  c.q[qid] = (c.q[qid] ?? 0) + add;
  try {
    localStorage.setItem(clockKey(sid), JSON.stringify(c));
  } catch {}
  return c;
}

export type LogEntry = { qid: string; skill_id: string; choice: number | null; reason: number | null; skipped: boolean };
const logKey = (sid: string) => `lb.diag.log.${sid}`;
function readLog(sid: string): LogEntry[] {
  try {
    const l = JSON.parse(localStorage.getItem(logKey(sid)) || "[]");
    return Array.isArray(l) ? (l as LogEntry[]) : [];
  } catch {
    return [];
  }
}
function pushLog(sid: string, e: LogEntry): LogEntry[] {
  const l = readLog(sid).filter((x) => x.qid !== e.qid);
  l.push(e);
  try {
    localStorage.setItem(logKey(sid), JSON.stringify(l));
  } catch {}
  return l;
}

export function DiagnosticFlow() {
  const router = useRouter();
  const [studentId, setStudentId] = useState<string | null>(null);
  const [session, setSession] = useState<DiagnosticSession | null>(null);
  const [progress, setProgress] = useState<DiagnosticProgress | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "starting" });
  const focusTarget = useRef<string | null>(null);
  const [clockState, setClock] = useState<Clock>({ total: 0, q: {} });
  const [log, setLog] = useState<LogEntry[]>([]);
  useEffect(() => {
    if (session) {
      setClock(readClock(session.session_id));
      setLog(readLog(session.session_id));
    }
  }, [session]);
  const openQid = phase.kind === "question" ? phase.question.question_id : null;

  function leaveQuestion() {
    if (!session) return;
    if (phase.kind === "question") setClock(addTime(session.session_id, phase.question.question_id, (Date.now() - phase.shownAt) / 1000));
    if (phase.kind === "review") setClock(addTime(session.session_id, "_review", (Date.now() - phase.shownAt) / 1000));
  }

  async function review(qid: string) {
    if (!session) return;
    const e = log.find((x) => x.qid === qid);
    if (!e) return;
    leaveQuestion();
    setPhase({ kind: "loading_question" });
    try {
      const q = await diagnosticApi.getQuestion(qid);
      focusTarget.current = "question-stem";
      setPhase({ kind: "review", question: q, choice: e.choice, reason: e.reason, skipped: e.skipped, shownAt: Date.now() });
    } catch (err) {
      setPhase({ kind: "question_error", message: msg(err, "Couldn't open that question.") });
    }
  }

  useEffect(() => {
    if (!focusTarget.current) return;
    const el = document.getElementById(focusTarget.current);
    focusTarget.current = null;
    el?.focus();
  }, [phase]);

  const start = useCallback(async (id: string) => {
    setPhase({ kind: "starting" });
    try {
      const s = await diagnosticApi.startSession(id);
      setSession(s);
      setProgress(s.progress);
      if (s.status === "finished") {
        void loadResult(id, s.session_id);
      } else {
        setPhase({ kind: "intro" });
      }
    } catch (e) {
      setPhase({
        kind: "start_error",
        message: msg(e, "Couldn't open the test."),
        needsProfile: e instanceof ApiError && e.status === 409,
      });
    }
  }, []);

  useEffect(() => {
    const s = getSession();
    if (!s) {
      router.replace("/login");
      return;
    }
    setStudentId(s.student_id);
    void start(s.student_id);
  }, [router, start]);

  async function loadQuestion(jumpTo?: string) {
    if (!studentId || !session) return;
    if (jumpTo || phase.kind === "review") leaveQuestion();
    setPhase({ kind: "loading_question" });
    try {
      const nx =
        jumpTo && diagnosticApi.jump
          ? await diagnosticApi.jump(studentId, session.session_id, jumpTo)
          : await diagnosticApi.next(studentId, session.session_id);
      setProgress(nx.progress);
      if (nx.status === "stop") {
        await loadResult(studentId, session.session_id);
        return;
      }
      const q = await diagnosticApi.getQuestion(nx.question.question_id);
      focusTarget.current = "question-stem";
      setPhase({ kind: "question", question: q, explanation: nx.explanation, shownAt: Date.now() });
    } catch (e) {
      setPhase({ kind: "question_error", message: msg(e, "Couldn't load the next question.") });
    }
  }

  async function loadResult(id: string, sessionId: string) {
    setPhase({ kind: "finishing" });
    try {
      const result = await diagnosticApi.getResult(id, sessionId);
      focusTarget.current = "result-heading";
      setPhase({ kind: "result", result });
    } catch (e) {
      setPhase({ kind: "result_error", message: msg(e, "Couldn't work out your results.") });
    }
  }

  async function submit(question: RenderedQuestion, choice: number | null, extra: SubmitExtra, shownAt: number): Promise<string | null> {
    if (!studentId || !session) return "Session lost. Reload the page.";
    try {
      const answer = await diagnosticApi.answer({
        student_id: studentId,
        session_id: session.session_id,
        question_id: question.question_id,
        choice,
        reason_choice: extra.reason_choice,
        response: extra.response,
        confidence: extra.confidence,
        time_spent_sec: Math.round((readClock(session.session_id).q[question.question_id] ?? 0) + (Date.now() - shownAt) / 1000),
      });
      setProgress(answer.progress);
      setClock(addTime(session.session_id, question.question_id, (Date.now() - shownAt) / 1000));
      setLog(
        pushLog(session.session_id, {
          qid: question.question_id,
          skill_id: question.skill_id,
          choice: extra.response === null ? choice : null,
          reason: extra.reason_choice,
          skipped: choice === null && extra.response === null,
        }),
      );
      void loadQuestion();
      return null;
    } catch (e) {
      return `${msg(e, "Couldn't send your answer.")} Your choice is still selected; try again.`;
    }
  }

  const inTest = ["loading_question", "question", "feedback", "review", "question_error"].includes(phase.kind);

  const now = useNow(phase.kind === "question" || phase.kind === "review");
  const live = phase.kind === "question" || phase.kind === "review" ? Math.max(0, (now - phase.shownAt) / 1000) : 0;
  const leftSec = progress ? progress.budget_sec - clockState.total - live : null;
  const onQuestion = phase.kind === "question" ? (clockState.q[phase.question.question_id] ?? 0) + live : 0;
  const timeUp = useRef(false);
  useEffect(() => {
    if (phase.kind !== "question" || leftSec === null || leftSec > 0 || timeUp.current || !studentId || !session) return;
    timeUp.current = true;
    void diagnosticTimeUp(studentId).then(() => loadResult(studentId, session.session_id));
  });

  return (
    <DiagnosticShell
      session={session}
      progress={inTest ? progress : null}
      clock={progress && leftSec !== null ? <Countdown leftSec={leftSec} totalSec={progress.budget_sec} /> : null}
      onExit={() => {
        if (phase.kind === "question" && session) addTime(session.session_id, phase.question.question_id, (Date.now() - phase.shownAt) / 1000);
        router.push("/dashboard");
      }}
      onJump={phase.kind === "question" || phase.kind === "review" ? (skillId) => void loadQuestion(skillId) : undefined}
      log={log}
      openQid={openQid}
      onReview={phase.kind === "question" || phase.kind === "review" ? (qid) => void review(qid) : undefined}
      onCurrent={phase.kind === "review" ? () => void loadQuestion() : undefined}
      onSignOut={() => {
        clearSession();
        router.replace("/login");
      }}
    >
      {phase.kind === "starting" && <Loading label="Getting your test ready…" />}

      {phase.kind === "start_error" && (
        <section aria-labelledby="start-error-heading">
          <h1 id="start-error-heading" className="mb-4 text-[1.875rem] leading-tight font-extrabold tracking-tight">
            The test couldn&apos;t open
          </h1>
          {phase.needsProfile ? (
            <div className="rounded-panel border border-rule bg-surface p-5">
              <p>{phase.message}</p>
              <Link href="/onboarding" className="mt-3 inline-block font-bold text-accent underline underline-offset-4 hover:text-accent-strong">
                Go to setup
              </Link>
            </div>
          ) : (
            <ErrorNote message={phase.message} onRetry={() => studentId && start(studentId)} />
          )}
        </section>
      )}

      {phase.kind === "intro" && session && progress && <DiagnosticIntro session={session} progress={progress} onStart={() => loadQuestion()} />}

      {phase.kind === "loading_question" && <Loading label="Picking your next question…" />}

      {phase.kind === "question_error" && (
        <div className="space-y-3">
          <ErrorNote message={`${phase.message} Your answers so far are saved.`} onRetry={() => loadQuestion()} />
          <p className="text-graphite">You can also close this page and come back later; you&apos;ll continue from the same question.</p>
        </div>
      )}

      {phase.kind === "review" && session && progress && (
        <QuestionCard
          key={`review-${phase.question.question_id}`}
          session={session}
          progress={progress}
          question={phase.question}
          explanation=""
          feedback={{ choice: phase.choice, reason: phase.reason, skipped: phase.skipped }}
          onSubmit={() => Promise.resolve(null)}
          onContinue={() => loadQuestion()}
          feedbackView={
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-field border border-line bg-surface px-4 py-3">
              <p className="text-[0.9375rem] text-graphite">{phase.skipped ? "You marked this one as \u201cI don\u2019t know\u201d." : "Answered. Answers can\u2019t be changed in this test."}</p>
              <button type="button" onClick={() => void loadQuestion()} className="h-10 rounded-field bg-accent px-4 font-bold text-white hover:bg-accent-strong">
                Back to current question
              </button>
            </div>
          }
        />
      )}

      {(phase.kind === "question" || phase.kind === "feedback") && session && progress && (
        <QuestionCard
          key={phase.question.question_id}
          session={session}
          progress={progress}
          question={phase.question}
          explanation=""
          feedback={phase.kind === "feedback" ? { choice: phase.choice, reason: phase.reason, skipped: phase.skipped, answer: phase.answer } : null}
          onSubmit={(choice, extra) => (phase.kind === "question" ? submit(phase.question, choice, extra, phase.shownAt) : Promise.resolve(null))}
          onContinue={() => loadQuestion()}
          timer={phase.kind === "question" ? <QuestionClock sec={onQuestion} /> : null}
        />
      )}

      {phase.kind === "finishing" && <Loading label="Working out your results…" />}

      {phase.kind === "result_error" && session && (
        <ErrorNote message={`${phase.message} Your answers are saved.`} onRetry={() => studentId && loadResult(studentId, session.session_id)} />
      )}

      {phase.kind === "result" && studentId && (
        <ResultView studentId={studentId} result={phase.result} />
      )}
    </DiagnosticShell>
  );
}

function QuestionClock({ sec }: { sec: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.9375rem] text-graphite tabular-nums" aria-label={`Time on this question: ${clock(sec)}`}>
      <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2M9 2h6" strokeLinecap="round" />
      </svg>
      <span className="font-mono font-bold text-ink">{clock(sec)}</span>
    </span>
  );
}
