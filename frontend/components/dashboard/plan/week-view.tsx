"use client";

import { useMemo, useState } from "react";
import type { ScheduleDay } from "@/lib/api";
import { ErrorNote } from "@/components/ui/states";
import { useDashboard, useScreenContext } from "../context";
import { addDays, isoDay, mins, mondayOf, parseDay } from "../format";
import { splitTitle, useSchedule } from "../use-schedule";
import { WeeklyReview } from "./weekly-review";

const BLOCK = {
  new: "border-l-accent bg-surface",
  revision: "border-l-graphite/50 bg-soft",
} as const;
const LABEL = { new: "Learn", revision: "Revision" } as const;

export function WeekView() {
  const schedule = useSchedule();
  const { openChat } = useDashboard();
  const [offset, setOffset] = useState(0);
  const today = isoDay(new Date());
  const start = addDays(mondayOf(new Date()), offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => isoDay(addDays(start, i)));
  const byDate = useMemo(() => new Map((schedule.data?.calendar ?? []).map((d) => [d.date, d])), [schedule.data]);

  const week = days.map((d) => byDate.get(d));
  const total = week.reduce((a, d) => a + (d?.minutes ?? 0), 0);
  useScreenContext({
    screen: "the Plan screen, Week tab",
    facts: week
      .map((d, i) => `${days[i]}: ${d?.tasks.map((t) => `${LABEL[t.type]} ${t.minutes} min ${splitTitle(t.title).text}`).join("; ") || "rest"}`)
      .join("\n"),
    suggestions: ["I have exams next week", "Can I study less this week?", "Which day is the heaviest?"],
  });

  if (schedule.error) return <ErrorNote message={schedule.error} onRetry={schedule.retry} />;
  if (!schedule.data) return <div className="h-80 animate-pulse rounded-panel border border-line bg-surface" />;

  const range = `${parseDay(days[0]).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} to ${parseDay(days[6]).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;

  return (
    <div className="space-y-5">
      <section aria-label="This week" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setOffset((o) => o - 1)} className="flex size-8 items-center justify-center rounded-field border border-line bg-surface hover:border-ink" aria-label="Previous week">
              ‹
            </button>
            <button type="button" onClick={() => setOffset((o) => o + 1)} className="flex size-8 items-center justify-center rounded-field border border-line bg-surface hover:border-ink" aria-label="Next week">
              ›
            </button>
            <p className="ml-1 font-bold">{range}</p>
            <p className="text-[0.9375rem] text-graphite">· {mins(total)} planned</p>
          </div>
          {offset !== 0 && (
            <button type="button" onClick={() => setOffset(0)} className="text-[0.9375rem] font-bold text-accent">
              This week
            </button>
          )}
        </div>

        <div className="no-scrollbar overflow-x-auto">
          <div className="grid min-w-[52rem] grid-cols-7 gap-2">
            {days.map((d, i) => (
              <DayColumn key={d} date={d} day={week[i]} today={d === today} />
            ))}
          </div>
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-graphite">
          <li className="flex items-center gap-2">
            <span aria-hidden className="h-3 w-[3px] bg-accent" /> Learn
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className="h-3 w-[3px] bg-graphite/50" /> Revision
          </li>
        </ul>
      </section>

      <WeeklyReview />
      <section className="rounded-panel border border-line bg-surface p-4">
        <h2 className="font-extrabold">Exams and breaks</h2>
        <p className="mt-1 text-[0.9375rem] text-graphite">Tell Manabi about a busy stretch and your plan gets lighter for those days.</p>
        <button type="button" onClick={() => openChat("I have exams from ")} className="mt-2 text-[0.9375rem] font-bold text-accent" aria-controls="buddy-panel">
          Add one
        </button>
      </section>
    </div>
  );
}

function DayColumn({ date, day, today }: { date: string; day?: ScheduleDay; today: boolean }) {
  const dt = parseDay(date);
  return (
    <div className={"flex min-h-64 flex-col rounded-panel border bg-surface p-2 " + (today ? "border-accent" : "border-line")}>
      <p className="px-1 pb-2 text-[0.8125rem] text-graphite">
        {dt.toLocaleDateString("en-IN", { weekday: "short" })} <b className={"text-[0.9375rem] " + (today ? "text-accent" : "text-ink")}>{dt.getDate()}</b>
      </p>
      {day?.tasks.length ? (
        <ul className="space-y-1.5">
          {day.tasks.map((t, i) => {
            const k = t.type;
            return (
              <li key={`${t.item_id}-${i}`} className={`rounded-[4px] border border-line border-l-[3px] px-2 py-1.5 ${BLOCK[k]}`}>
                <p className="line-clamp-3 text-[0.8125rem] leading-snug font-bold">{splitTitle(t.title).text}</p>
                <p className="text-[0.75rem] text-graphite">{t.minutes} min</p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-1 text-[0.8125rem] text-graphite">Rest day</p>
      )}
    </div>
  );
}
