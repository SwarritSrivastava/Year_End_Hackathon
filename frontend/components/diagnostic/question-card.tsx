"use client";

import { useEffect, useState } from "react";
import type { AnswerResponse, AnswerValue, Confidence, DiagnosticProgress, DiagnosticSession, RenderedQuestion } from "@/lib/api";
import { FORMAT_LABEL, TypedAnswer, initialResponse, isTyped, responseReady, stemWithGaps } from "./answer-inputs";
import { Kbd } from "./diagnostic-intro";

const LETTERS = ["A", "B", "C", "D", "E"];
const CONFIDENCE: { value: Confidence; label: string; key: string }[] = [
  { value: "sure", label: "I'm sure", key: "S" },
  { value: "unsure", label: "Not sure", key: "N" },
  { value: "guess", label: "Guessing", key: "G" },
];

export type SubmitExtra = { reason_choice: number | null; confidence: Confidence | null; response: AnswerValue | null };

export type Revealed = { answer_set?: number[]; answer_order?: number[]; blanks_ok?: boolean[] };

export function QuestionCard({
  session,
  progress,
  question,
  feedback,
  onSubmit,
  onContinue,
  meta,
  feedbackView,
  extra,
  skipLabel,
  timer,
}: {
  session?: DiagnosticSession;
  progress?: DiagnosticProgress;
  question: RenderedQuestion;
  explanation: string;
  feedback: { choice: number | null; reason?: number | null; answer?: AnswerResponse; skipped?: boolean; revealed?: Revealed } | null;
  meta?: React.ReactNode;
  feedbackView?: React.ReactNode;
  extra?: React.ReactNode;
  skipLabel?: string;
  timer?: React.ReactNode;
  onSubmit: (choice: number | null, extra: SubmitExtra) => Promise<string | null>;
  onContinue: () => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [reason, setReason] = useState<number | null>(null);
  const [response, setResponse] = useState<AnswerValue | null>(() => initialResponse(question));
  const [busy, setBusy] = useState<Confidence | "skip" | null>(null);
  const typed = isTyped(question);
  const twoTier = !typed && !!question.reason_options?.length;
  const ready = typed ? responseReady(question, response) : selected !== null && (!twoTier || reason !== null);
  const [error, setError] = useState<string | null>(null);

  const tested = session?.skills.filter((s) => s.covered) ?? [];
  const sectionNo = tested.findIndex((s) => s.skill_id === question.skill_id) + 1;
  const skill = session?.skills.find((s) => s.skill_id === question.skill_id);
  const locked = feedback !== null || busy !== null;

  async function send(choice: number | null, confidence: Confidence | null, skip = false) {
    if (locked) return;
    const none = skip || (!typed && choice === null);
    setBusy(none ? "skip" : (confidence ?? "unsure"));
    setError(null);
    const err = await onSubmit(none ? null : choice, {
      reason_choice: none || typed ? null : reason,
      confidence: none ? null : confidence,
      response: typed && !none ? response : null,
    });
    setBusy(null);
    if (err) setError(err);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement;
      const onButton = target.tagName === "BUTTON" || target.tagName === "A" || target.tagName === "SUMMARY";
      if (feedback) {
        if (e.key === "Enter" && !onButton) {
          e.preventDefault();
          onContinue();
        }
        return;
      }
      if (busy) return;
      if (target.tagName === "TEXTAREA" || (target.tagName === "INPUT" && !["radio", "checkbox"].includes((target as HTMLInputElement).type))) return;
      const k = e.key.toLowerCase();
      const byNumber = /^[1-9]$/.test(k) ? Number(k) - 1 : -1;
      const byLetter = k.length === 1 ? LETTERS.findIndex((l) => l.toLowerCase() === k) : -1;
      const idx = byNumber >= 0 ? byNumber : byLetter;
      const pickable = !typed || question.format === "multi_select";
      if (pickable && idx >= 0 && idx < question.options.length) {
        e.preventDefault();
        if (question.format === "multi_select") {
          const cur = Array.isArray(response) ? (response as number[]) : [];
          setResponse(cur.includes(idx) ? cur.filter((x) => x !== idx) : [...cur, idx].sort((a, b) => a - b));
        } else setSelected(idx);
        document.getElementById(`opt-${idx}`)?.focus();
        return;
      }
      const conf = CONFIDENCE.find((c) => c.key.toLowerCase() === k);
      if (conf && ready) {
        e.preventDefault();
        void send(selected, conf.value);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <section aria-labelledby="question-stem">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.9375rem]">
        {meta ?? (
          <span className="text-graphite">
            Section {sectionNo} of {tested.length} · <span className="font-bold text-ink">{skill?.name}</span>
          </span>
        )}
        {twoTier && <span className="text-graphite">· Answer and reason</span>}
        {typed && <span className="text-graphite">· {FORMAT_LABEL[question.format]}</span>}
        {timer && !feedback && <span className="sm:ml-auto">{timer}</span>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void send(selected, "unsure");
        }}
      >
        <fieldset disabled={feedback !== null}>
          <legend className="contents">
            <h1 id="question-stem" tabIndex={-1} className="text-[1.5rem] leading-snug font-extrabold focus:outline-none sm:text-[1.75rem]">
              {question.format === "fill_blank" ? stemWithGaps(question.stem) : question.stem}
            </h1>
          </legend>

          {question.code && (
            <pre className="mt-4 overflow-x-auto rounded-panel bg-night px-4 py-3 font-mono text-[0.9375rem] leading-relaxed text-night-text">
              <code>{question.code}</code>
            </pre>
          )}

          {typed && (
            <TypedAnswer question={question} value={response} onChange={setResponse} locked={feedback !== null} revealed={feedback?.revealed} />
          )}
          {!typed && (
          <div className="mt-6 space-y-2.5" role="radiogroup" aria-labelledby="question-stem">
            {question.options.map((opt, i) => {
              const isSel = (feedback ? feedback.choice : selected) === i;
              return (
                <label
                  key={i}
                  className={
                    "flex cursor-pointer items-start gap-3 rounded-field border bg-surface px-4 py-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent " +
                    (isSel ? "border-ink shadow-[inset_3px_0_0_var(--color-accent)]" : "border-rule hover:border-graphite") +
                    (feedback && !isSel ? " opacity-60" : "") +
                    (feedback ? " cursor-default" : "")
                  }
                >
                  <input
                    id={`opt-${i}`}
                    type="radio"
                    name="answer"
                    value={i}
                    checked={isSel}
                    onChange={() => setSelected(i)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden
                    className={
                      "grid size-7 shrink-0 place-items-center rounded-full border text-[0.875rem] font-bold " +
                      (isSel ? "border-ink bg-ink text-white" : "border-rule text-graphite")
                    }
                  >
                    {LETTERS[i]}
                  </span>
                  <span className="pt-0.5">{opt}</span>
                </label>
              );
            })}
          </div>
          )}
          {twoTier && (
            <div className="mt-6">
              <p id="reason-label" className="font-bold">
                Why? Pick the reason
              </p>
              <p className="text-[0.875rem] text-graphite">Both the answer and the reason must be right.</p>
              <div className="mt-2 space-y-2" role="radiogroup" aria-labelledby="reason-label">
                {question.reason_options!.map((opt, i) => {
                  const isSel = (feedback ? feedback.reason : reason) === i;
                  return (
                    <label
                      key={i}
                      className={
                        "flex cursor-pointer items-start gap-3 rounded-field border bg-surface px-4 py-2.5 text-[0.9375rem] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent " +
                        (isSel ? "border-ink shadow-[inset_3px_0_0_var(--color-accent)]" : "border-rule hover:border-graphite") +
                        (feedback && !isSel ? " opacity-60" : "")
                      }
                    >
                      <input type="radio" name="reason" value={i} checked={isSel} onChange={() => setReason(i)} className="sr-only" />
                      <span aria-hidden className={"mt-0.5 size-4 shrink-0 rounded-full border " + (isSel ? "border-ink bg-ink" : "border-graphite")} />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </fieldset>
        {extra && !feedback && <div className="mt-4">{extra}</div>}

        {!feedback && (
          <>
            {error && (
              <p role="alert" className="mt-4 rounded-field border border-danger/40 bg-danger-wash px-4 py-3 text-danger">
                {error}
              </p>
            )}
            <div className="mt-6" role="group" aria-labelledby="confidence-label">
              <p id="confidence-label" className="font-bold">
                {ready
                  ? "How sure are you? Submit with one tap"
                  : twoTier
                    ? "Pick an answer and a reason"
                    : typed
                      ? question.format === "short_answer"
                        ? "Write your explanation"
                        : question.format === "ordering"
                          ? "Put the steps in order"
                          : question.format === "multi_select"
                            ? "Pick every true option"
                            : "Type your answer"
                      : "Pick an answer"}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                {CONFIDENCE.map((c, i) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => void send(selected, c.value)}
                    disabled={!ready || busy !== null}
                    className={
                      "h-12 rounded-field px-5 font-bold disabled:cursor-not-allowed disabled:opacity-50 " +
                      (i === 0 ? "bg-accent text-white hover:bg-accent-strong" : "border border-ink bg-surface hover:bg-chalk")
                    }
                  >
                    {busy === c.value ? "Checking…" : c.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void send(null, null, true)}
                  disabled={busy !== null}
                  className="h-12 rounded-field border border-rule bg-surface px-4 font-bold text-graphite hover:border-graphite disabled:opacity-50"
                >
                  {busy === "skip" ? "Saving…" : (skipLabel ?? "I don't know")}
                </button>
              </div>
              <p className="mt-2 hidden text-[0.875rem] text-graphite sm:block">
                {(!typed || question.format === "multi_select") && (
                  <>
                    <Kbd>1</Kbd>–<Kbd>{question.options.length}</Kbd> {typed ? "tick" : "choose"} ·{" "}
                  </>
                )}
                {typed && question.format !== "multi_select" ? "Outside the answer box: " : ""}
                <Kbd>S</Kbd> sure · <Kbd>N</Kbd> not sure · <Kbd>G</Kbd> guessing
              </p>
            </div>
          </>
        )}
      </form>

      {feedback &&
        (feedbackView ??
          (feedback.answer && session && progress ? (
            <Feedback
              session={session}
              progress={progress}
              question={question}
              feedback={{ skipped: feedback.skipped ?? feedback.choice === null, answer: feedback.answer }}
              onContinue={onContinue}
            />
          ) : null))}
    </section>
  );
}

function Feedback({
  session,
  progress,
  question,
  feedback,
  onContinue,
}: {
  session: DiagnosticSession;
  progress: DiagnosticProgress;
  question: RenderedQuestion;
  feedback: { skipped: boolean; answer: AnswerResponse };
  onContinue: () => void;
}) {
  const { answer, skipped } = feedback;
  const names = Object.fromEntries(session.skills.map((s) => [s.skill_id, s.name]));
  const here = progress.skills.find((s) => s.skill_id === question.skill_id)!;
  const nextSkill = progress.skills.find((s) => s.state === "active");
  const newlySkipped = progress.skills.filter((s) => s.skip_reason === `foundation_weak:${question.skill_id}` || s.skip_reason === `inferred:${question.skill_id}`);

  const verdict = skipped ? "Noted, no problem." : answer.correct ? "Right." : "Not this one.";
  const line =
    answer.difficulty_change === "up"
      ? `The next ${names[question.skill_id]} question is a step harder.`
      : answer.difficulty_change === "down"
        ? `The next ${names[question.skill_id]} question is a step easier.`
        : answer.difficulty_change === "same"
          ? `The next ${names[question.skill_id]} question is at the same level, on another part of the skill.`
          : answer.difficulty_change === "new_skill"
            ? here.state === "done" || here.state === "skipped"
              ? `${names[question.skill_id]} is decided for now: ${here.n_correct} of ${here.n_items} right.`
              : `Switching to the skill we are least sure about; ${names[question.skill_id]} comes back later.`
            : `That was the last question: ${here.n_correct} of ${here.n_items} right in ${names[question.skill_id]}.`;

  const label = answer.difficulty_change === "end" ? "See my results" : answer.difficulty_change === "new_skill" && nextSkill ? `Start ${names[nextSkill.skill_id]}` : "Next question";

  return (
    <div className="mt-6 rounded-panel border-2 border-ink bg-surface p-5" aria-live="polite">
      <h2 id="feedback-heading" tabIndex={-1} className="flex items-center gap-2 text-[1.25rem] font-extrabold focus:outline-none">
        <span
          aria-hidden
          className={
            "grid size-7 place-items-center rounded-full text-[0.875rem] " +
            (!skipped && answer.correct ? "bg-ink text-white" : "border-2 border-graphite text-graphite")
          }
        >
          {skipped ? "?" : answer.correct ? "✓" : "✕"}
        </span>
        {verdict}
      </h2>
      <p className="mt-2">{line}</p>
      {newlySkipped.length > 0 && (
        <p className="mt-2 text-graphite">
          No need to test {newlySkipped.map((s) => names[s.skill_id]).join(" and ")} now: {newlySkipped.length > 1 ? "they are" : "it is"} linked to{" "}
          {names[question.skill_id]} in the prerequisite graph, so this result already tells us enough. Marked as inferred, not tested.
        </p>
      )}
      {answer.difficulty_change === "new_skill" && nextSkill && <p className="mt-2 text-graphite">Next up: {names[nextSkill.skill_id]}.</p>}
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button type="button" onClick={onContinue} className="h-12 rounded-field bg-accent px-6 font-bold text-white hover:bg-accent-strong">
          {label}
        </button>
        <span className="hidden text-[0.875rem] text-graphite sm:inline">
          or press <Kbd>Enter</Kbd>
        </span>
      </div>
    </div>
  );
}
