"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { coachingApi, type CoachingExplanation, type CoachingFollowUp, type CoachingGrade, type CoachingLanguage, type CoachingQuestion } from "@/lib/api/coaching";
import { ApiError } from "@/lib/api";
import { LANGUAGES, loadLanguage } from "@/lib/languages";
import { clearSession, getSession } from "@/lib/session";
import { useAsync } from "@/lib/use-async";
import { ErrorNote } from "@/components/ui/states";
import { pillDark, studioCard } from "@/components/studio/styles";
import { BuddyMarkdown } from "./buddy-markdown";
import { useScreenContext } from "./context";
import { ListenButton } from "./listen-button";
import { PageHeader, PageSkeleton } from "./page-bits";

const languages = LANGUAGES.filter((entry) => isCoachingLanguage(entry.code));
const textLink = "font-bold text-accent-strong underline underline-offset-4";

function isCoachingLanguage(value: string): value is CoachingLanguage {
  return value === "en-IN" || value === "hi-IN" || value === "ta-IN";
}

type Step =
  | { kind: "starter" }
  | { kind: "explain"; choice: number; explanation: CoachingExplanation }
  | { kind: "practice"; followUp: CoachingFollowUp }
  | { kind: "done"; grade: CoachingGrade };

function Quiz({ question, language, busy, onAnswer, action }: {
  question: CoachingQuestion;
  language: CoachingLanguage;
  busy: boolean;
  onAnswer: (answer: number) => void;
  action: string;
}) {
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const answer = new FormData(event.currentTarget).get("choice");
    if (typeof answer === "string" && !busy) onAnswer(Number(answer));
  }

  return (
    <form onSubmit={send} className="space-y-4">
      <div className="text-lg font-bold" lang={language}><BuddyMarkdown text={question.stem} /></div>
      <fieldset disabled={busy} className="space-y-3" aria-label="Answer choices">
        <pre className="overflow-x-auto rounded-field border border-line bg-chalk p-4 text-sm" aria-label="Python code"><code>{question.code}</code></pre>
        {question.options.map((option, index) => (
          <label key={option} className="flex cursor-pointer items-center gap-3 rounded-field border border-line px-3 py-2.5 hover:border-ink has-checked:border-accent has-checked:bg-chalk">
            <input type="radio" name="choice" value={index} required className="size-4 shrink-0 accent-accent" />
            <code className="min-w-0 break-words">{option.replace(/^`|`$/g, "")}</code>
          </label>
        ))}
      </fieldset>
      <button disabled={busy} className={pillDark}>{busy ? "Checking…" : action}</button>
    </form>
  );
}

function Explanation({ value, studentId, busy, onContinue }: {
  value: CoachingExplanation;
  studentId: string;
  busy: boolean;
  onContinue: (answer?: string) => void;
}) {
  const [answer, setAnswer] = useState("");
  return (
    <>
      <p className="text-sm font-bold text-graphite">{value.correct ? "You kept the original order." : "Here’s what that line does."}</p>
      <div className="mt-2 border-l-4 border-accent pl-4" lang={value.language}>
        <BuddyMarkdown text={value.text} />
        <ListenButton studentId={studentId} text={value.text} language={value.language} />
      </div>
      <Link href={`/dashboard/lesson?topic=${encodeURIComponent(value.lesson.topic_id)}`} target="_blank" rel="noopener"
        className={`mt-3 inline-block text-sm ${textLink}`}>
        Read {value.lesson.title} (opens in a new tab)
      </Link>
      <form className="mt-6 space-y-3 border-t border-line pt-5" onSubmit={(event) => {
        event.preventDefault();
        if (answer.trim() && !busy) onContinue(answer);
      }}>
        <div lang={value.language}><BuddyMarkdown text={value.prompt} /></div>
        {value.prism_available && (
          <>
            <label htmlFor="coach-explanation" className="block text-sm font-bold">Your explanation</label>
            <textarea id="coach-explanation" value={answer} onChange={(event) => setAnswer(event.target.value)}
              lang={value.language} maxLength={800} rows={3} disabled={busy}
              className="w-full rounded-field border border-rule bg-chalk px-3 py-2 focus-visible:outline-accent" />
          </>
        )}
        <div className="flex flex-wrap items-center gap-4">
          {value.prism_available && <button className={pillDark} disabled={busy || !answer.trim()}>{busy ? "Choosing a question…" : "Get feedback and practise"}</button>}
          <button type="button" onClick={() => onContinue()} disabled={busy}
            className={value.prism_available ? `${textLink} min-h-11 disabled:opacity-50` : pillDark}>
            {value.prism_available ? "Skip to practice" : "Continue to practice"}
          </button>
        </div>
      </form>
    </>
  );
}

async function withEnglishFallback<T>(run: () => Promise<T>, fallback: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) return fallback();
    throw error;
  }
}

export function DashboardCoachingScreen() {
  useScreenContext({
    screen: "guided practice on Python lists",
    facts: "This is ungraded coaching. Offer hints and explain list copying and sorting when asked.",
    suggestions: [],
  });
  return <CoachingScreen />;
}

export function CoachingScreen() {
  const router = useRouter();
  function returnIfExpired(cause: unknown) {
    if (!(cause instanceof ApiError) || cause.status !== 401) return false;
    clearSession();
    router.replace("/login");
    return true;
  }

  const starter = useAsync(async () => {
    try {
      const question = await coachingApi.starter();
      return { question, studentId: getSession()?.student_id ?? "" };
    } catch (cause) {
      if (returnIfExpired(cause)) return null;
      throw cause;
    }
  }, [router]);
  const [step, setStep] = useState<Step>({ kind: "starter" });
  const [language, setLanguage] = useState<CoachingLanguage>("en-IN");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const preferred = loadLanguage();
    if (isCoachingLanguage(preferred)) setLanguage(preferred);
  }, []);
  useEffect(() => heading.current?.focus(), [step.kind]);

  async function advance(load: () => Promise<Step>) {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      setStep(await load());
    } catch (cause) {
      if (!returnIfExpired(cause)) setError(cause instanceof Error ? cause.message : "Could not open the next step. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (starter.error) return <ErrorNote message={starter.error} onRetry={starter.retry} />;
  if (!starter.data) return <PageSkeleton title="Guided practice" />;

  const shownLanguage = step.kind === "explain" ? step.explanation.language
    : step.kind === "practice" ? step.followUp.language
    : step.kind === "done" ? step.grade.language : language;
  const current = { starter: 0, explain: 1, practice: 2, done: 2 }[step.kind];
  const titles = ["Try a question", "Explain it back", "Try the next question"];
  let content: ReactNode;

  if (step.kind === "starter") {
    content = (
      <>
        <label className="mb-5 flex flex-wrap items-center gap-3 text-sm font-bold">
          Coaching language
          <select className="min-h-10 rounded-field border border-rule bg-surface px-3 font-normal" value={language}
            disabled={busy} onChange={(event) => {
              if (isCoachingLanguage(event.target.value)) setLanguage(event.target.value);
            }}>
            {languages.map(({ code, label }) => <option key={code} value={code} lang={code}>{label}</option>)}
          </select>
        </label>
        <Quiz question={starter.data.question} language="en-IN" busy={busy} action="Show me why" onAnswer={(choice) => void advance(async () => ({
          kind: "explain", choice,
          explanation: await withEnglishFallback(() => coachingApi.explain(choice, language), () => coachingApi.explain(choice, "en-IN")),
        }))} />
      </>
    );
  } else if (step.kind === "explain") {
    content = <Explanation value={step.explanation} studentId={starter.data.studentId} busy={busy} onContinue={(answer) => void advance(async () => ({
      kind: "practice",
      followUp: await withEnglishFallback(
        () => coachingApi.followUp(step.choice, step.explanation.language, answer),
        async () => {
          const fallback = await coachingApi.followUp(step.choice, "en-IN");
          return answer ? { ...fallback, feedback: { status: "unavailable", revisit: null } } : fallback;
        },
      ),
    }))} />;
  } else if (step.kind === "practice") {
    const { question, feedback } = step.followUp;
    content = (
      <>
        <div className="mb-4 text-sm text-graphite">
          {feedback.status === "prism" ? feedback.revisit
            ? <><p className="font-bold">One point to revisit</p><div lang={shownLanguage}><BuddyMarkdown text={feedback.revisit} /></div></>
            : "Your explanation covered the key idea. Try it in a different situation."
            : feedback.status === "unavailable"
              ? "Extra feedback is unavailable. This question follows from your first answer."
              : "This question follows from your first answer."}
        </div>
        <Quiz question={question} language={shownLanguage} busy={busy} action="Check my answer" onAnswer={(choice) => void advance(async () => ({
          kind: "done",
          grade: await withEnglishFallback(
            () => coachingApi.grade(question.id, choice, shownLanguage),
            () => coachingApi.grade(question.id, choice, "en-IN"),
          ),
        }))} />
      </>
    );
  } else {
    content = (
      <>
        <div className="mb-4" lang={shownLanguage}><BuddyMarkdown text={step.grade.text} /></div>
        <p className="border-t border-line pt-4 text-sm text-graphite">
          This exercise doesn&apos;t change your skill level. Keep practising to unlock the separate mastery check.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/dashboard/practice?skill=programming" className={textLink}>Practise Python</Link>
          <Link href="/dashboard/today" className={textLink}>Open my plan for today</Link>
          <button type="button" className={textLink} onClick={() => { setError(null); setStep({ kind: "starter" }); }}>Try again</button>
        </div>
      </>
    );
  }

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Two names, one list?" subtitle="Guided practice · Python · about 5 minutes" />
      <ol aria-label="Coaching progress" className="grid grid-cols-3 gap-2">
        {titles.map((title, index) => (
          <li key={title} aria-current={index === current ? "step" : undefined}
            className={`border-t-2 pt-2 text-xs sm:text-sm ${index === current ? "border-accent font-bold" : "border-rule text-graphite"}`}>
            {index + 1}. {title}
          </li>
        ))}
      </ol>
      <section className={studioCard + " space-y-3 p-5 sm:p-6"} aria-labelledby="coaching-step">
        <h2 id="coaching-step" className="text-headline focus:outline-none" ref={heading} tabIndex={-1}>
          {step.kind === "done" ? (step.grade.correct ? "That’s right" : "Here’s what to revisit") : titles[current]}
        </h2>
        {error && <ErrorNote message={error} />}
        {step.kind !== "starter" && language !== "en-IN" && shownLanguage === "en-IN" &&
          <p role="status" className="text-sm text-graphite">Translation is unavailable. You can continue in English.</p>}
        {content}
      </section>
      {step.kind !== "done" && <Link href="/dashboard/today" className={`inline-flex min-h-11 items-center ${textLink}`}>Go to Today</Link>}
    </div>
  );
}
