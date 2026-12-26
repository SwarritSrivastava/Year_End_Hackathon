"use client";

import { useState } from "react";
import type { BuddyActResult } from "@/lib/api/dashboard-types";
import { ProposalCard } from "@/components/studio/proposal-card";
import { pillPanel } from "@/components/studio/styles";
import { BuddyMarkdown } from "../buddy-markdown";
import { useDashboard } from "../context";
import { stamp, triggerLabel } from "../format";
import { WeeklyReview } from "./weekly-review";

export function PlanCompanion() {
  const { data, pending, openChat } = useDashboard();
  const [result, setResult] = useState<BuddyActResult | null>(null);
  const plan = data.plan.plan;
  const ready = plan.path.filter((s) => s.status === "done").length;

  return (
    <>
      {pending && (
        <ProposalCard
          proposal={pending.proposal}
          running={pending.busy}
          disabled={pending.busy}
          onConfirm={() => {
            setResult(null);
            void pending.confirm().then(setResult);
          }}
          onDismiss={pending.dismiss}
        />
      )}
      {result && (
        <div role="status" className={"rounded-panel p-4 text-body-sm " + (result.status === "done" ? "bg-pastel-mint" : "border border-line bg-surface")}>
          <p className="text-label-lg">{result.title}</p>
          {result.lines.map((l) => (
            <div key={l} className="mt-1">
              <BuddyMarkdown text={l} />
            </div>
          ))}
        </div>
      )}
      <section aria-labelledby="plan-summary" className="rounded-panel border border-line bg-surface p-4">
        <h2 id="plan-summary" className="text-label-sm text-graphite">
          Skill path progress
        </h2>
        <p className="text-headline tabular-nums">
          {ready} of {plan.path.length} skills ready
        </p>
        <dl className="mt-3 divide-y divide-line text-body-sm">
          <Row label="Study left" value={`${Math.round(plan.total_hours)} h`} />
          <Row label="At this pace" value={plan.weeks_needed ? `${plan.weeks_needed} ${plan.weeks_needed === 1 ? "week" : "weeks"}` : "Done"} />
          <Row label="Last updated" value={stamp(data.plan.created_at)} />
          <Row label="Reason" value={triggerLabel(data.plan.trigger)} />
        </dl>
      </section>
      <section aria-labelledby="exams-h" className="rounded-panel border border-line bg-surface p-4">
        <h2 id="exams-h" className="text-headline-sm">
          Exams and breaks
        </h2>
        <p className="mt-1 text-body-sm text-graphite">Tell Manabi about a busy stretch and your plan gets lighter for those days.</p>
        <button type="button" onClick={() => openChat("I have exams from ")} className={pillPanel + " mt-3"} aria-controls="buddy-panel">
          Add one
        </button>
      </section>
      <WeeklyReview />
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-graphite">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  );
}
