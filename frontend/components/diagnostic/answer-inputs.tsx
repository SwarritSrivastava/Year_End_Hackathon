"use client";

import type { AnswerValue, RenderedQuestion } from "@/lib/api";

export type TypedFormat = "numeric" | "multi_select" | "ordering" | "fill_blank" | "short_answer";

export const FORMAT_LABEL: Record<TypedFormat, string> = {
  numeric: "Type the number",
  multi_select: "Select all that apply",
  ordering: "Put in order",
  fill_blank: "Fill in the blanks",
  short_answer: "Explain in words",
};

export const isTyped = (q: RenderedQuestion): q is RenderedQuestion & { format: TypedFormat } =>
  !!q.format && q.format !== "mcq" && q.format !== "two_tier";

const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

export function initialResponse(q: RenderedQuestion): AnswerValue | null {
  if (q.format === "ordering") return (q.steps ?? []).map((_, i) => i);
  if (q.format === "fill_blank") return (q.blanks ?? []).map(() => "");
  if (q.format === "multi_select") return [];
  return "";
}

export function responseReady(q: RenderedQuestion, r: AnswerValue | null): boolean {
  if (r === null) return false;
  switch (q.format) {
    case "numeric":
      return typeof r === "string" && r.trim().length > 0;
    case "multi_select":
      return Array.isArray(r) && r.length > 0;
    case "ordering":
      return Array.isArray(r) && r.length === (q.steps?.length ?? 0);
    case "fill_blank":
      return Array.isArray(r) && r.every((x) => String(x).trim().length > 0);
    case "short_answer":
      return typeof r === "string" && words(r) >= (q.min_words ?? 4);
    default:
      return false;
  }
}

export function stemWithGaps(stem: string): string {
  let n = 0;
  return stem.replace(/_{3,}/g, () => `__(${++n})__`);
}

export function describeResponse(q: RenderedQuestion, r: AnswerValue | null): string {
  if (r === null || r === "" || (Array.isArray(r) && !r.length)) return "I don't know";
  if (q.format === "multi_select" && Array.isArray(r)) return (r as number[]).map((i) => String.fromCharCode(65 + i)).join(", ");
  if (q.format === "ordering" && Array.isArray(r)) return (r as number[]).map((i) => q.steps?.[i]).join(" → ");
  if (q.format === "fill_blank" && Array.isArray(r)) return (r as string[]).map((x, i) => `(${i + 1}) ${x}`).join("; ");
  return String(r);
}

const box =
  "rounded-field border bg-surface px-4 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent";

export function TypedAnswer({
  question,
  value,
  onChange,
  locked,
  revealed,
}: {
  question: RenderedQuestion & { format: TypedFormat };
  value: AnswerValue | null;
  onChange: (v: AnswerValue) => void;
  locked: boolean;
  revealed?: { answer_set?: number[]; answer_order?: number[]; blanks_ok?: boolean[] };
}) {
  const q = question;

  if (q.format === "numeric") {
    const v = typeof value === "string" ? value : "";
    return (
      <div className="mt-6">
        <label htmlFor="numeric-answer" className="font-bold">
          Your answer
        </label>
        <div className="mt-1.5 flex max-w-sm items-center gap-2">
          <input
            id="numeric-answer"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={v}
            disabled={locked}
            onChange={(e) => onChange(e.target.value)}
            placeholder="e.g. 0.25, 1/4 or 2.5e-3"
            className="h-12 w-full rounded-field border border-rule bg-surface px-3 text-[1.125rem] tabular-nums focus:border-ink focus:outline-none disabled:bg-chalk"
          />
          {q.unit && <span className="shrink-0 font-bold text-graphite">{q.unit}</span>}
        </div>
        <p className="mt-1.5 text-[0.875rem] text-graphite">A small rounding difference is accepted. Fractions and percentages work too.</p>
      </div>
    );
  }

  if (q.format === "multi_select") {
    const picked = Array.isArray(value) ? (value as number[]) : [];
    const toggle = (i: number) => onChange(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i].sort((a, b) => a - b));
    return (
      <div className="mt-6 space-y-2.5" role="group" aria-labelledby="question-stem">
        <p className="text-[0.9375rem] text-graphite">Pick every option that is true. There can be more than one.</p>
        {q.options.map((opt, i) => {
          const on = picked.includes(i);
          const key = revealed?.answer_set?.includes(i);
          return (
            <label
              key={i}
              className={
                `${box} flex cursor-pointer items-start gap-3 transition-colors ` +
                (on ? "border-ink shadow-[inset_3px_0_0_var(--color-accent)]" : "border-rule hover:border-graphite") +
                (locked ? " cursor-default" : "")
              }
            >
              <input id={`opt-${i}`} type="checkbox" checked={on} disabled={locked} onChange={() => toggle(i)} className="sr-only" />
              <span
                aria-hidden
                className={"grid size-7 shrink-0 place-items-center rounded-[4px] border text-[0.875rem] font-bold " + (on ? "border-ink bg-ink text-white" : "border-rule text-graphite")}
              >
                {on ? "✓" : String.fromCharCode(65 + i)}
              </span>
              <span className="pt-0.5">{opt}</span>
              {revealed?.answer_set && (
                <span className={"ml-auto shrink-0 pt-0.5 text-[0.8125rem] font-bold " + (key ? "text-good" : "text-graphite")}>
                  {key ? (on ? "Right pick" : "Missed") : on ? "Not true" : ""}
                </span>
              )}
            </label>
          );
        })}
      </div>
    );
  }

  if (q.format === "ordering") {
    const order = Array.isArray(value) ? (value as number[]) : (q.steps ?? []).map((_, i) => i);
    const move = (pos: number, d: -1 | 1) => {
      const next = [...order];
      const t = pos + d;
      if (t < 0 || t >= next.length) return;
      [next[pos], next[t]] = [next[t], next[pos]];
      onChange(next);
      requestAnimationFrame(() => document.getElementById(`step-${next[t]}-${d < 0 ? "up" : "down"}`)?.focus());
    };
    return (
      <div className="mt-6">
        <p className="text-[0.9375rem] text-graphite">Use the arrows to move each step. First step at the top.</p>
        <ol className="mt-2 space-y-2" aria-label="Your order">
          {order.map((s, pos) => {
            const right = revealed?.answer_order ? revealed.answer_order[pos] === s : null;
            return (
              <li key={s} className={`${box} flex items-center gap-3 border-rule py-2.5`}>
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-[0.875rem] font-bold text-white">
                  {pos + 1}
                </span>
                <span className="min-w-0 flex-1">{q.steps?.[s]}</span>
                {right !== null && <span className={"shrink-0 text-[0.8125rem] font-bold " + (right ? "text-good" : "text-graphite")}>{right ? "In place" : "Moves"}</span>}
                {!locked && (
                  <span className="flex shrink-0 gap-1">
                    <button
                      id={`step-${s}-up`}
                      type="button"
                      onClick={() => move(pos, -1)}
                      disabled={pos === 0}
                      aria-label={`Move "${q.steps?.[s]}" up`}
                      className="grid size-9 place-items-center rounded-field border border-rule hover:border-ink disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      id={`step-${s}-down`}
                      type="button"
                      onClick={() => move(pos, 1)}
                      disabled={pos === order.length - 1}
                      aria-label={`Move "${q.steps?.[s]}" down`}
                      className="grid size-9 place-items-center rounded-field border border-rule hover:border-ink disabled:opacity-30"
                    >
                      ↓
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  if (q.format === "fill_blank") {
    const vals = Array.isArray(value) ? (value as string[]) : [];
    return (
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {(q.blanks ?? []).map((b, i) => (
          <div key={i}>
            <label htmlFor={`blank-${i}`} className="font-bold">
              Blank ({i + 1})
            </label>
            <input
              id={`blank-${i}`}
              type="text"
              inputMode={b.kind === "number" ? "decimal" : "text"}
              autoComplete="off"
              spellCheck={false}
              value={vals[i] ?? ""}
              disabled={locked}
              onChange={(e) => onChange(Object.assign([...vals], { [i]: e.target.value }) as string[])}
              className={
                "mt-1 h-12 w-full rounded-field border bg-surface px-3 text-[1.0625rem] focus:border-ink focus:outline-none disabled:bg-chalk " +
                (revealed?.blanks_ok ? (revealed.blanks_ok[i] ? "border-good" : "border-danger") : "border-rule")
              }
            />
            {revealed?.blanks_ok && <p className="mt-1 text-[0.8125rem] font-bold">{revealed.blanks_ok[i] ? "Right" : "Not this"}</p>}
          </div>
        ))}
      </div>
    );
  }

  const text = typeof value === "string" ? value : "";
  const n = words(text);
  const max = q.max_chars ?? 800;
  const min = q.min_words ?? 4;
  return (
    <div className="mt-6">
      <label htmlFor="written-answer" className="font-bold">
        Your explanation
      </label>
      <p id="written-help" className="text-[0.875rem] text-graphite">
        Two to four sentences in your own words.{q.rubric_points ? ` A full answer covers ${q.rubric_points} points.` : ""} {q.rubric_hint ?? ""}
      </p>
      <textarea
        id="written-answer"
        aria-describedby="written-help written-count"
        rows={5}
        maxLength={max}
        value={text}
        disabled={locked}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full rounded-field border border-rule bg-surface px-3 py-2.5 leading-relaxed focus:border-ink focus:outline-none disabled:bg-chalk"
      />
      <p id="written-count" className="mt-1 text-[0.8125rem] text-graphite" aria-live="polite">
        {n} word{n === 1 ? "" : "s"}
        {n > 0 && n < min ? ` · at least ${min} to submit` : ""} · {text.length}/{max} characters
      </p>
    </div>
  );
}
