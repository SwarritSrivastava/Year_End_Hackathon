"use client";

import Link from "next/link";
import { useState } from "react";
import type { PathStep, StepStage } from "@/lib/api";
import { TestStrip } from "@/components/tests/scheduled";
import { CheckIcon, ChevronIcon } from "@/components/ui/icons";
import { useDashboard, useScreenContext } from "../context";
import { mins, pct } from "../format";
import { ResourceLinks } from "../resource-links";
import { useSchedule } from "../use-schedule";

const STAGE: Record<StepStage, { label: string; badge: string }> = {
  done: { label: "At goal level", badge: "border-ink bg-ink text-white" },
  now: { label: "Now", badge: "border-accent bg-accent text-white" },
  next: { label: "Next", badge: "border-accent bg-surface text-accent" },
  later: { label: "Later", badge: "border-rule bg-surface text-graphite" },
};

export function PathView() {
  const { data } = useDashboard();
  const schedule = useSchedule();
  const plan = data.plan.plan;
  const done = plan.path.filter((s) => s.status === "done").length;
  const [open, setOpen] = useState<string | null>(plan.path.find((s) => s.status === "now")?.skill_id ?? null);

  useScreenContext({
    screen: "the Plan screen, skill path tab",
    facts: plan.path
      .map((s) => `${s.order}. ${s.name}: ${STAGE[s.status].label}, ${pct(s.mastery)} of ${pct(s.required_level)} needed. ${s.why.summary}`)
      .join("\n"),
    suggestions: ["Why is this the first skill?", "Which skill unlocks the most?", "How long until I reach my goal?"],
  });

  return (
    <div>
      <section aria-label="Path summary" className="flex flex-wrap gap-x-10 gap-y-4 rounded-panel border border-line bg-surface p-5">
        <Fact value={`${done} of ${plan.path.length}`} label="skills at goal level" />
        <Fact value={`${Math.round(plan.total_hours)} h`} label="of study left" />
        <Fact value={plan.weeks_needed ? `${plan.weeks_needed} ${plan.weeks_needed === 1 ? "week" : "weeks"}` : "Done"} label={`at ${plan.hours_per_week} h a week`} />
      </section>

      <ol className="mt-6 space-y-3">
        {plan.path.map((s) => (
          <Step key={s.skill_id} step={s} open={open === s.skill_id} onToggle={() => setOpen(open === s.skill_id ? null : s.skill_id)} />
        ))}
      </ol>

      <div className="mt-8">
        <TestStrip schedule={schedule.data} />
      </div>
    </div>
  );
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-[1.5rem] leading-tight font-extrabold">{value}</p>
      <p className="text-[0.875rem] text-graphite">{label}</p>
    </div>
  );
}

function Step({ step: s, open, onToggle }: { step: PathStep; open: boolean; onToggle: () => void }) {
  const stage = STAGE[s.status];
  const minutes = s.topics.reduce((a, t) => a + t.minutes, 0);
  return (
    <li className={"rounded-panel border bg-surface " + (s.status === "now" ? "border-accent" : "border-line")}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`step-${s.skill_id}`}
        onClick={onToggle}
        className="flex w-full items-center gap-4 rounded-panel px-4 py-4 text-left hover:bg-chalk sm:px-5"
      >
        <span aria-hidden className={"grid size-9 shrink-0 place-items-center rounded-full border-2 font-extrabold " + stage.badge}>
          {s.status === "done" ? <CheckIcon className="size-4" /> : s.order}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="text-lg font-extrabold">{s.name}</span>
            <span className={"text-[0.875rem] font-bold " + (s.status === "now" ? "text-accent" : "text-graphite")}>
              {stage.label}
              {s.foundation ? " · foundation" : ""}
            </span>
          </span>
          <span
            role="img"
            aria-label={`${pct(s.mastery)} now, ${pct(s.required_level)} needed`}
            className="relative mt-2 block h-2 rounded-full bg-soft"
          >
            <span className={"absolute inset-y-0 left-0 rounded-full " + (s.status === "done" ? "bg-ink" : "bg-accent")} style={{ width: pct(s.mastery) }} />
            <span className="absolute -top-1 h-4 w-0.5 bg-ink" style={{ left: pct(s.required_level) }} />
          </span>
          <span className="mt-1.5 block text-[0.875rem] text-graphite">
            {pct(s.mastery)} now, {pct(s.required_level)} needed
            {minutes > 0 && ` · ${mins(minutes)} of study`}
          </span>
        </span>
        <ChevronIcon className={"size-5 shrink-0 text-graphite transition-transform " + (open ? "-rotate-90" : "rotate-90")} />
      </button>
      {open && (
        <div id={`step-${s.skill_id}`} className="space-y-4 border-t border-line px-4 py-4 sm:px-5">
          <p>{s.description}</p>
          <div>
            <h3 className="font-bold">Why it&apos;s here</h3>
            <p className="mt-1 text-graphite">{s.why.summary}</p>
            <p className="mt-1 text-[0.875rem] text-graphite">Based on: {s.why.evidence_source}</p>
          </div>
          {(s.waiting_for.length > 0 || s.unlocks.length > 0) && (
            <p className="text-[0.9375rem]">
              {s.waiting_for.length > 0 && <>Starts after {s.waiting_for.join(", ")}. </>}
              {s.unlocks.length > 0 && <>Leads to {s.unlocks.join(", ")}.</>}
            </p>
          )}
          {s.topics.length > 0 && (
            <div>
              <h3 className="font-bold">What you&apos;ll study</h3>
              <ul className="mt-1 divide-y divide-line">
                {s.topics.map((t, i) => (
                  <li key={`${t.title}-${i}`} className="flex justify-between gap-4 py-2">
                    <span>
                      {t.title}
                      {t.topic_id && <span className="ml-2 text-[0.8125rem] font-bold text-accent">Lesson</span>}
                    </span>
                    <span className="shrink-0 text-graphite">{mins(t.minutes)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {s.resources.length > 0 && (
            <div>
              <h3 className="font-bold">Free resources</h3>
              <ResourceLinks resources={s.resources} compact className="mt-1" />
            </div>
          )}
          <Link
            href={`/dashboard/practice?skill=${encodeURIComponent(s.skill_id)}`}
            className="inline-flex h-10 items-center rounded-field border border-ink px-4 font-bold hover:bg-chalk"
          >
            Practise this skill
          </Link>
        </div>
      )}
    </li>
  );
}
