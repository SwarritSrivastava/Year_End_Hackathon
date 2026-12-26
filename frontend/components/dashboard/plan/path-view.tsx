"use client";

import Link from "next/link";
import { useState } from "react";
import type { PathStep, StepStage } from "@/lib/api";
import { TestStrip } from "@/components/tests/scheduled";
import { ExpandMoreSymbol } from "@/components/ui/symbols";
import { pillDark } from "@/components/studio/styles";
import { useDashboard, useScreenContext } from "../context";
import { mins, pct } from "../format";
import { ResourceLinks } from "../resource-links";
import { useSchedule } from "../use-schedule";

const plain = { card: "border border-line bg-surface", number: "bg-panel", badge: "bg-panel text-graphite", text: "text-graphite" };

const STAGE: Record<StepStage, { fact: string; label: string; card: string; number: string; badge: string; text: string }> = {
  done: { fact: "At goal level", label: "Ready", card: "bg-pastel-mint", number: "bg-surface", badge: "bg-surface", text: "" },
  now: { fact: "Now", label: "Active", card: "border-2 border-ink bg-pastel-rose", number: "bg-ink text-white", badge: "bg-ink text-white", text: "" },
  next: { fact: "Next", label: "Next", ...plain },
  later: { fact: "Later", label: "Later", ...plain },
};

export function PathView() {
  const { data } = useDashboard();
  const schedule = useSchedule();
  const plan = data.plan.plan;
  const [open, setOpen] = useState<string | null>(null);
  const openAt = plan.path.findIndex((s) => s.skill_id === open);
  const order = new Map(plan.path.map((s) => [s.name, s.order]));

  useScreenContext({
    screen: "the Plan screen, skill path tab",
    facts: plan.path
      .map((s) => `${s.order}. ${s.name}: ${STAGE[s.status].fact}, ${pct(s.mastery)} of ${pct(s.required_level)} needed. ${s.why.summary}`)
      .join("\n"),
    suggestions: ["Why is this the first skill?", "Which skill unlocks the most?", "How long until I reach my goal?"],
  });

  return (
    <div className="flex flex-col gap-6">
      <ol aria-label="Ordered skill path" className="grid gap-4 md:grid-cols-2">
        {plan.path.map((s, i) => (
          <Step
            key={s.skill_id}
            step={s}
            order={order}
            open={i === openAt}
            wide={i === openAt || (openAt % 2 === 1 && i === openAt - 1)}
            onToggle={() => setOpen(i === openAt ? null : s.skill_id)}
          />
        ))}
      </ol>
      <TestStrip schedule={schedule.data} />
    </div>
  );
}

function Step({ step: s, order, open, wide, onToggle }: { step: PathStep; order: Map<string, number>; open: boolean; wide: boolean; onToggle: () => void }) {
  const stage = STAGE[s.status];
  const minutes = s.topics.reduce((a, t) => a + t.minutes, 0);
  const steps = s.prerequisites.flatMap((p) => order.get(p) ?? []).sort((a, b) => a - b);
  const needs = [steps.length ? `${steps.length > 1 ? "Steps" : "Step"} ${steps.join(", ")}` : "", ...s.prerequisites.filter((p) => !order.has(p))].filter(Boolean);
  const prereq = needs.length ? `Prereq: ${needs.join(", ")}` : "No prerequisites";
  const state = s.status === "done" ? "At goal level" : s.status === "now" ? "Next recommended" : `${pct(s.mastery)} of ${pct(s.required_level)} needed`;
  return (
    <li className={`flex flex-col rounded-card ${stage.card} ${wide ? "md:col-span-2" : ""}`}>
      <h2 className="flex flex-1">
        <button type="button" aria-expanded={open} aria-controls={`step-${s.skill_id}`} onClick={onToggle} className="flex w-full items-center gap-4 rounded-card p-4 text-left sm:p-6">
          <span className={"flex size-9 shrink-0 items-center justify-center rounded-full font-mono text-label tabular-nums " + stage.number}>{s.order}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-headline-sm break-words">{s.name}</span>
            <span className={"block text-body-sm font-normal " + stage.text}>
              {prereq} · {state}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <span className={"rounded-full px-2 py-1 text-label-sm " + stage.badge}>{stage.label}</span>
            <ExpandMoreSymbol className={"-mr-2 size-5 transition-transform " + (open ? "rotate-180" : "")} />
          </span>
        </button>
      </h2>
      {open && (
        <div id={`step-${s.skill_id}`} className="mx-4 mb-4 space-y-4 rounded-panel bg-surface p-4 text-[0.9375rem] sm:mx-6 sm:mb-6 sm:p-6">
          <div>
            <span role="img" aria-label={`${pct(s.mastery)} now, ${pct(s.required_level)} needed`} className="relative block h-2 rounded-full bg-panel">
              <span className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: pct(s.mastery) }} />
              <span className="absolute -top-1 h-4 w-0.5 bg-ink" style={{ left: `min(${pct(s.required_level)}, calc(100% - 2px))` }} />
            </span>
            <p className="mt-2 text-body-sm text-graphite">
              {pct(s.mastery)} now, {pct(s.required_level)} needed
              {minutes > 0 && ` · ${mins(minutes)} of study`}
              {s.foundation && " · foundation skill"}
            </p>
          </div>
          <p>{s.description}</p>
          <div>
            <h3 className="text-label-lg">Why it&apos;s here</h3>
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
              <h3 className="text-label-lg">What you&apos;ll study</h3>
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
              <h3 className="text-label-lg">Free resources</h3>
              <ResourceLinks resources={s.resources} compact className="mt-1" />
            </div>
          )}
          <Link
            href={`/dashboard/practice?skill=${encodeURIComponent(s.skill_id)}`}
            className={pillDark}
          >
            Practise this skill
          </Link>
        </div>
      )}
    </li>
  );
}
