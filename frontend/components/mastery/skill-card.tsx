"use client";

import { phi } from "@/lib/mastery/irt";
import type { CheckDecision } from "@/lib/mastery/types";
import type { SkillView } from "@/lib/mastery/client";

const pct = (x: number) => `${Math.min(99, Math.max(0, Math.round(x * 100)))}%`;

export const STATUS_LABEL: Record<string, { label: string; tone: "strong" | "mid" | "weak" | "muted" }> = {
  mastered: { label: "Mastered", tone: "strong" },
  check_almost: { label: "Almost: one condition left", tone: "mid" },
  check_not_yet: { label: "Check: not yet", tone: "weak" },
  ready: { label: "Ready for the mastery check", tone: "mid" },
  practising: { label: "Practising", tone: "mid" },
  above_bar: { label: "Above the bar (test)", tone: "mid" },
  below_bar: { label: "Below the bar", tone: "weak" },
  uncertain: { label: "Not sure yet", tone: "mid" },
  inferred_above: { label: "Inferred above, not tested", tone: "muted" },
  inferred_below: { label: "Inferred below, not tested", tone: "muted" },
  not_reached: { label: "Not tested yet", tone: "muted" },
  not_tested: { label: "Not tested yet", tone: "muted" },
  not_covered: { label: "No questions yet", tone: "muted" },
};

export function StatusChip({ status }: { status: string }) {
  const s = STATUS_LABEL[status] ?? { label: status, tone: "muted" as const };
  return (
    <span
      className={
        "rounded-full px-2.5 py-0.5 text-[0.8125rem] font-bold " +
        (s.tone === "strong"
          ? "bg-ink text-white"
          : s.tone === "weak"
            ? "bg-accent-wash text-accent-strong"
            : s.tone === "mid"
              ? "border border-ink"
              : "border border-dashed border-graphite text-graphite")
      }
    >
      {s.tone === "strong" ? "✓ " : ""}
      {s.label}
    </span>
  );
}

export function EstimateBar({ s, label }: { s: Pick<SkillView, "theta" | "se" | "mastery" | "required_level" | "name">; label?: string }) {
  const lo = phi(s.theta - s.se);
  const hi = phi(s.theta + s.se);
  return (
    <div
      className="relative mt-3 h-2.5 rounded-full bg-chalk"
      role="img"
      aria-label={label ?? `${s.name}: estimate ${pct(s.mastery)} (likely ${pct(lo)} to ${pct(hi)}), goal needs ${pct(s.required_level)}`}
    >
      <div className="absolute inset-y-0 rounded-full bg-ink/15" style={{ left: pct(lo), width: `${Math.max(1, Math.round((hi - lo) * 100))}%` }} />
      <div className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: pct(s.mastery) }} />
      <div className="absolute -top-1.5 h-5.5 w-0.5 bg-accent" style={{ left: pct(s.required_level) }} />
    </div>
  );
}

export function KcBars({ kcs, compact = false }: { kcs: { kc_id: string; name: string; p_learned: number }[]; compact?: boolean }) {
  return (
    <ul className={compact ? "mt-2 space-y-1.5" : "mt-3 space-y-2"}>
      {kcs.map((k) => (
        <li key={k.kc_id} className="grid grid-cols-[minmax(0,1fr)_7rem_3rem] items-center gap-3 text-[0.875rem]">
          <span className="truncate">{k.name}</span>
          <span className="relative h-2 rounded-full bg-chalk" aria-hidden>
            <span className={"absolute inset-y-0 left-0 rounded-full " + (k.p_learned >= 0.95 ? "bg-good" : "bg-ink")} style={{ width: pct(k.p_learned) }} />
            <span className="absolute -top-1 h-4 w-0.5 bg-graphite" style={{ left: "95%" }} />
          </span>
          <span className="text-right tabular-nums text-graphite">{pct(k.p_learned)}</span>
        </li>
      ))}
    </ul>
  );
}

export function MisconceptionCards({ items }: { items: SkillView["misconceptions"] }) {
  if (!items.length) return null;
  return (
    <ul className="mt-3 space-y-2">
      {items.map((m) => (
        <li key={m.id} className="rounded-field border-l-4 border-accent bg-accent-wash/50 px-3 py-2 text-[0.9375rem]">
          <span className="font-bold">Pattern to fix:</span> {m.text}.{" "}
          <span className="text-graphite">({pct(m.belief)} belief from your answers; a skill can&apos;t be mastered while this is live.)</span>
        </li>
      ))}
    </ul>
  );
}

const OUTCOME: Record<CheckDecision["outcome"], { title: string; body: string }> = {
  mastered: { title: "Mastered", body: "All four conditions hold. The skill is closed, skills that build on it unlock, and it comes back for a short re-check in 14 and 60 days." },
  almost: { title: "Almost", body: "Only one condition is missing. A short second round on fresh questions aims at exactly that." },
  not_yet: { title: "Not yet", body: "Back to practice on the parts named below, then the check reopens with new questions." },
};

export function MasteryDecisionCard({ decision, certifiedBy }: { decision: CheckDecision; certifiedBy?: "server" | "browser" }) {
  const o = OUTCOME[decision.outcome];
  return (
    <section aria-labelledby={`mc-${decision.skill_id}`} className={"rounded-panel border-2 bg-surface p-5 " + (decision.outcome === "mastered" ? "border-ink" : "border-rule")}>
      <h3 id={`mc-${decision.skill_id}`} className="text-[1.25rem] font-extrabold">
        Mastery check: {o.title}
      </h3>
      <p className="mt-1 text-graphite">{o.body}</p>
      <ul className="mt-4 space-y-2.5">
        {decision.conditions.map((c) => (
          <li key={c.id} className="flex gap-3">
            <span
              aria-hidden
              className={
                "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[0.8125rem] font-bold " +
                (c.applicable === false ? "border border-dashed border-graphite text-graphite" : c.pass ? "bg-ink text-white" : "border-2 border-accent text-accent-strong")
              }
            >
              {c.applicable === false ? "–" : c.pass ? "✓" : "✕"}
            </span>
            <div>
              <p className="font-bold">
                {c.id} · {c.label}
                <span className="sr-only">{c.applicable === false ? " (not applicable)" : c.pass ? " (met)" : " (not met)"}</span>
              </p>
              <p className="text-[0.875rem] text-graphite">{c.test}</p>
            </div>
          </li>
        ))}
      </ul>
      {decision.reasons.length > 0 && (
        <div className="mt-4 rounded-field bg-chalk px-4 py-3">
          <p className="font-bold">What is missing</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {decision.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-[0.8125rem] text-graphite">
        Decided by code from tested answers only: {decision.evidence.mastery} held-out check answers, {decision.evidence.diagnostic} diagnostic answers and{" "}
        {decision.evidence.practice} un-hinted practice answers after the skill was ready. Self-ratings and grades never count.
        {certifiedBy === "server" ? " Re-checked by the server from its own grades." : ""}
      </p>
    </section>
  );
}

export function SkillMasteryCard({ s, children }: { s: SkillView; children?: React.ReactNode }) {
  return (
    <li className="rounded-panel border border-rule bg-surface px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-bold">{s.name}</p>
        <StatusChip status={s.status} />
      </div>
      {s.covered ? (
        <>
          <EstimateBar s={s} />
          <p className="mt-2.5 flex flex-wrap gap-x-4 text-[0.875rem] text-graphite">
            <span>
              Estimate <span className="font-bold text-ink">{pct(s.mastery)}</span>
            </span>
            <span>Goal needs {pct(s.required_level)}</span>
            
          </p>
          <p className="mt-1 text-[0.8125rem] text-graphite">
            Evidence: {s.evidence.tested} tested answer{s.evidence.tested === 1 ? "" : "s"}, {s.evidence.practice} practice answer{s.evidence.practice === 1 ? "" : "s"}
            {s.evidence.prior_sources.length ? `; starting point from ${s.evidence.prior_sources.join(", ")} (not used for certification)` : "; no self-rating"}
            {s.inferred_from.length ? `; inferred from ${s.inferred_from.join(", ")}` : ""}.
          </p>
          <details className="mt-2">
            <summary className="cursor-pointer text-[0.875rem] font-bold underline decoration-rule underline-offset-4">Parts of this skill</summary>
            <KcBars kcs={s.kcs} compact />
            <p className="mt-1 text-[0.8125rem] text-graphite">Each part is learned at 95% (the grey line). All parts learned unlock the mastery check.</p>
          </details>
          <MisconceptionCards items={s.misconceptions} />
          {s.mastered?.retention_due.length ? (
            <p className="mt-2 text-[0.875rem] text-graphite">Re-check due {s.mastered.retention_due.join(" and ")}.</p>
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-[0.9375rem] text-graphite">No checked questions for this skill yet. Its level comes from your own rating until a check exists.</p>
      )}
      {children}
    </li>
  );
}
