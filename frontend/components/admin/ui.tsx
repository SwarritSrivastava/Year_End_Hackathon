"use client";

import type { AuditEntry, PipelineStep, PlanDiff, StepStatus } from "@/lib/api";
import { pct, stamp, triggerLabel } from "@/components/dashboard/format";
import { DiffView } from "@/components/dashboard/page-bits";

export const inputCls = "h-10 w-full rounded-field border border-rule bg-surface px-3 text-[0.9375rem] focus:border-ink focus:outline-none";
export const btnPrimary = "inline-flex h-10 items-center justify-center rounded-field bg-accent px-4 text-[0.9375rem] font-bold text-white hover:bg-accent-strong disabled:opacity-60";
export const btnSecondary = "inline-flex h-10 items-center justify-center rounded-field border border-rule bg-surface px-4 text-[0.9375rem] font-bold hover:border-ink disabled:opacity-60";
export const btnQuiet = "inline-flex h-10 items-center justify-center rounded-field px-3 font-bold hover:bg-chalk disabled:opacity-60";

export function Field({ label, id, hint, children }: { label: string; id: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-[0.875rem] font-bold">
        {label}
      </label>
      {hint && <p className="text-[0.8125rem] text-graphite">{hint}</p>}
      <div className="mt-1">{children}</div>
    </div>
  );
}

export function Card({ title, id, action, children, className = "" }: { title?: string; id?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={"rounded-panel bg-surface p-5 border border-line " + className}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && (
            <h3 id={id} className="font-extrabold">
              {title}
            </h3>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const STATUS: Record<StepStatus, { label: string; cls: string; mark: string }> = {
  ok: { label: "Done", cls: "bg-ink text-white", mark: "✓" },
  warning: { label: "Needs attention", cls: "bg-accent text-white", mark: "!" },
  failed: { label: "Failed", cls: "bg-danger-wash text-danger", mark: "✕" },
};

export function StatusMark({ status }: { status: StepStatus }) {
  const s = STATUS[status];
  return (
    <span aria-label={s.label} title={s.label} className={"inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-extrabold " + s.cls}>
      {s.mark}
    </span>
  );
}

export function Pill({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn" | "bad" | "info"; children: React.ReactNode }) {
  const dot = { neutral: "bg-rule", good: "bg-ink", warn: "bg-accent", bad: "bg-accent", info: "bg-graphite" }[tone];
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-bold whitespace-nowrap">
      <span aria-hidden className={"size-2 rounded-full " + dot} />
      {children}
    </span>
  );
}

export function StepsList({ steps }: { steps: PipelineStep[] }) {
  return (
    <ol className="space-y-2">
      {steps.map((s, i) => (
        <li key={`${s.id}-${i}`} className="flex gap-3">
          <StatusMark status={s.status} />
          <div className="min-w-0">
            <p className="font-bold leading-6">{s.label}</p>
            <p className="text-[0.9375rem] break-words text-graphite">{s.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Readiness({ before, after }: { before: number | null; after: number }) {
  const d = before === null ? null : Math.round((after - before) * 100);
  return (
    <span className="font-bold">
      {pct(before)} → {pct(after)}
      {d !== null && d !== 0 && <span className={d > 0 ? "ml-1 text-good" : "ml-1 text-accent-strong"}>({d > 0 ? "+" : ""}{d} pts)</span>}
    </span>
  );
}

export function PlanChange({ diff, skills }: { diff: PlanDiff | null; skills: Record<string, string> }) {
  if (!diff) return <p className="text-graphite">First plan for this student; nothing to compare yet.</p>;
  if (diff.unchanged) return <p className="text-graphite">The new data was recorded, but the plan didn&apos;t need to change.</p>;
  return <DiffView diff={diff} skills={skills} />;
}

const ACTION: Record<string, string> = {
  "admin.login": "Signed in",
  "student.edited": "Profile edited",
  "student.score_added": "Score recorded",
  "lesson_search.rebuilt": "Lesson search built",
  "system.reset": "Reset to seed data",
};

export function AuditList({ items, onTarget }: { items: AuditEntry[]; onTarget?: (t: string) => void }) {
  if (!items.length) return <p className="text-graphite">Nothing yet.</p>;
  return (
    <ul className="divide-y divide-rule">
      {items.map((a) => (
        <li key={a.id} className="flex gap-3 py-2.5">
          <StatusMark status={a.status} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-bold">{ACTION[a.action] ?? a.action}</span>
              {a.target && onTarget ? (
                <button type="button" onClick={() => onTarget(a.target!)} className="text-[0.875rem] text-accent">
                  {a.target.length > 12 ? `${a.target.slice(0, 8)}…` : a.target}
                </button>
              ) : a.target ? (
                <span className="text-[0.875rem] text-graphite">{a.target.length > 12 ? `${a.target.slice(0, 8)}…` : a.target}</span>
              ) : null}
              <span className="text-[0.8125rem] text-graphite">
                {stamp(a.at)}
                {a.duration_ms !== null && ` · ${(a.duration_ms / 1000).toFixed(1)} s`}
                {a.actor_email && ` · ${a.actor_email}`}
              </span>
            </p>
            <p className="text-[0.9375rem] break-words">{a.summary}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export const trigger = (t: string | null) => (t ? triggerLabel(t) : "none");
