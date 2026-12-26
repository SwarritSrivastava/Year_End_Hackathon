"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Schedule, ScheduleDay } from "@/lib/api";
import { ErrorNote } from "@/components/ui/states";
import { useDashboard, useScreenContext } from "./context";
import { DayTasks, GroupHead, taskKey, useTaskChecks } from "./day-tasks";
import { isoDay, longDate, mins, parseDay, addDays } from "./format";
import { splitTitle, useSchedule } from "./use-schedule";
import { PageHeader, PageSkeleton } from "./page-bits";
import { testHref, useScheduledTests, type DayTest } from "@/components/tests/scheduled";
import { TEST_MAX_ITEMS } from "@/lib/mastery/scheduled-tests";
import { CheckIcon } from "@/components/ui/icons";
import { DiagnosticBanner } from "./diagnostic-banner";
import { StudyNotes } from "./study-notes";

export function TodayScreen() {
  const schedule = useSchedule();
  const checks = useTaskChecks();
  const today = isoDay(new Date());
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;

  if (schedule.error) return <ErrorNote message={schedule.error} onRetry={schedule.retry} />;
  if (!schedule.data) return <PageSkeleton title="Today" />;
  return <TodayView s={schedule.data} date={date} today={today} onPick={setPicked} checks={checks} />;
}

function TodayView({
  s,
  date,
  today,
  onPick,
  checks,
}: {
  s: Schedule;
  date: string;
  today: string;
  onPick: (d: string) => void;
  checks: ReturnType<typeof useTaskChecks>;
}) {
  const { data, studentId } = useDashboard();
  const tests = useScheduledTests(s);
  const dayTest = tests.byDate.get(date);
  const byDate = useMemo(() => new Map(s.calendar.map((d) => [d.date, d])), [s]);
  const day: ScheduleDay = byDate.get(date) ?? {
    date,
    weekday: parseDay(date).toLocaleDateString("en-IN", { weekday: "short" }),
    study_day: false,
    minutes: 0,
    tasks: [],
  };
  const isToday = date === today;
  const stripDays = useMemo(() => {
    const first = [today, s.start].filter(Boolean).sort().pop()!;
    const last = s.calendar.length ? s.calendar[s.calendar.length - 1].date : first;
    const out: string[] = [];
    for (let d = parseDay(first); out.length < 120; d = addDays(d, 1)) {
      const k = isoDay(d);
      if (k > last && out.length >= 14) break;
      out.push(k);
    }
    return out;
  }, [today, s.start, s.calendar]);

  useScreenContext({
    screen: isToday ? "the Today screen" : `the day view for ${date}`,
    facts: [
      `date shown: ${longDate(parseDay(date))}`,
      `available per study day: ${s.minutes_per_study_day} min`,
      ...day.tasks.map((t) => `task (${t.type}, ${t.minutes} min): ${t.title}. Why: ${t.reason}`),
      ...(dayTest ? [`topic test on this day: ${dayTest.title}${dayTest.record?.ended_at ? " (already taken)" : ""}`] : []),
    ].join("\n"),
    suggestions: day.tasks.length
      ? [
          `How do I get through today's ${mins(day.minutes)} in one sitting?`,
          `Explain the first topic on my list in simple words`,
          "What happens if I skip a day?",
        ]
      : ["Nothing is planned today. What could I do instead?", "How does the planner decide my daily tasks?"],
  });

  const first = data.overview.name.split(" ")[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const restDay = !(day.study_day || day.tasks.length);
  const left = day.tasks.map((t, i) => ({ t, i })).filter(({ t, i }) => !checks.done.has(taskKey(day.date, t, i)));
  const leftMin = left.reduce((a, { t }) => a + t.minutes, 0);
  const dateText = longDate(parseDay(date)).replace(/^(\w+) (\d+) (\w+)$/, "$1, $2 $3");
  const title = !isToday
    ? longDate(parseDay(date))
    : restDay
      ? `Enjoy your ${parseDay(date).toLocaleDateString("en-IN", { weekday: "long" })}, ${first}`
      : `${hello}, ${first}`;
  const sub = restDay
    ? `${dateText} · nothing due today`
    : left.length
      ? `${dateText} · ${left.length} ${left.length === 1 ? "thing" : "things"} left, about ${mins(leftMin)}`
      : `${dateText} · all done`;

  const testRow = dayTest ? <TestGroup test={dayTest} today={today} /> : null;

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={sub}
        action={
          !isToday ? (
            <button type="button" onClick={() => onPick(today)} className="text-[0.9375rem] font-bold text-accent">
              Back to today
            </button>
          ) : null
        }
      />
      <div className="mt-6 border-t border-line" />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_18.5rem]">
        <div className="min-w-0">
          {isToday && <DiagnosticBanner studentId={studentId} />}
          <Hero day={day} days={stripDays} byDate={byDate} selected={date} today={today} onPick={onPick} done={checks.done} restDay={restDay} />
          {isToday && (
            <Link href="/dashboard/coaching" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-panel border border-line border-l-4 border-l-accent bg-surface px-4 py-3 hover:border-accent focus-visible:outline-accent">
              <span>
                <span className="block font-bold">Two names, one list?</span>
                <span className="text-sm text-graphite">Try a Python question and get coaching in English, Hindi or Tamil.</span>
              </span>
              <span className="font-bold text-accent-strong">Guided practice <span aria-hidden>→</span></span>
            </Link>
          )}

          {checks.error && (
            <div className="mt-4">
              <ErrorNote message={checks.error} />
            </div>
          )}

          <div className="mt-7">
            {!restDay ? (
              <DayTasks day={day} done={checks.done} onToggle={(k) => void checks.toggle(k)} testGroup={testRow} />
            ) : (
              <>
                {testRow}
                <Tomorrow byDate={byDate} date={date} />
              </>
            )}
          </div>
        </div>

        <aside className="space-y-4">
          <ComingUp tests={tests.tests.filter((t) => t.date > date && !t.record?.ended_at).slice(0, 2)} />
          <StudyNotes key={studentId} studentId={studentId} />
        </aside>
      </div>
    </div>
  );
}

function Hero({
  day,
  days,
  byDate,
  selected,
  today,
  onPick,
  done,
  restDay,
}: {
  day: ScheduleDay;
  days: string[];
  byDate: Map<string, ScheduleDay>;
  selected: string;
  today: string;
  onPick: (d: string) => void;
  done: Set<string>;
  restDay: boolean;
}) {
  const planned = day.tasks.reduce((a, t) => a + t.minutes, 0);
  const finished = day.tasks.reduce((a, t, i) => a + (done.has(taskKey(day.date, t, i)) ? t.minutes : 0), 0);
  const WIN = 7;
  const selIdx = Math.max(0, days.indexOf(selected));
  const [page, setPage] = useState(Math.floor(selIdx / WIN));
  useEffect(() => setPage(Math.floor(Math.max(0, days.indexOf(selected)) / WIN)), [selected, days]);
  const pages = Math.max(1, Math.ceil(days.length / WIN));
  const shown = days.slice(page * WIN, page * WIN + WIN);
  const arrow = "grid size-8 place-items-center rounded-field border border-line text-ink hover:border-ink disabled:cursor-default disabled:opacity-30";
  return (
    <section aria-label="Today at a glance" className="flex flex-wrap items-center justify-between gap-5 rounded-panel border border-line bg-surface p-4 sm:p-5">
      <div className="min-w-[12rem] flex-1">
        <p className="text-[2rem] leading-none font-extrabold tracking-tight">{restDay ? "Rest day" : mins(planned)}</p>
        <p className="mt-2 text-[0.9375rem] text-graphite">
          {restDay ? "No tasks today." : `${day.tasks.length} ${day.tasks.length === 1 ? "thing" : "things"} today · ${mins(finished)} done`}
        </p>
        {!restDay && (
          <div className="mt-3 h-1.5 max-w-xs overflow-hidden rounded-full bg-accent-wash" role="img" aria-label={`${mins(finished)} of ${mins(planned)} done`}>
            <div className="h-full bg-ink" style={{ width: `${planned ? (finished / planned) * 100 : 0}%` }} />
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5">
      <button type="button" aria-label="Earlier days" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} className={arrow}>
        <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m15 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <ol className="grid grid-cols-7 gap-1 sm:gap-1.5" aria-label="Days">
        {shown.map((d) => {
          const dd = byDate.get(d);
          const has = !!dd?.tasks.length;
          const allDone = has && dd!.tasks.every((t, i) => done.has(taskKey(d, t, i)));
          const sel = d === selected;
          const dt = parseDay(d);
          return (
            <li key={d}>
              <button
                type="button"
                onClick={() => onPick(d)}
                aria-current={sel ? "date" : undefined}
                aria-label={`${longDate(dt)}: ${has ? (allDone ? "all done" : `${mins(dd!.minutes)} planned`) : "rest day"}`}
                className={
                  "flex w-[2.3rem] flex-col items-center gap-1 rounded-field border py-2 sm:w-12 " +
                  (sel ? "border-accent shadow-[inset_0_-2px_0_var(--color-accent)]" : "border-line hover:border-ink")
                }
              >
                <span className="text-[0.75rem] text-graphite">{dt.toLocaleDateString("en-IN", { weekday: "short" })}</span>
                <span className="text-[0.9375rem] leading-none font-extrabold">{dt.getDate()}</span>
                <span aria-hidden className="mt-0.5 flex size-4 items-center justify-center">
                  {!has ? (
                    <span className="size-3 rounded-full bg-line" />
                  ) : allDone ? (
                    <span className="flex size-4 items-center justify-center rounded-full bg-ink text-white">
                      <CheckIcon className="size-3" />
                    </span>
                  ) : (
                    <span className={"size-3.5 rounded-full border-[1.5px] " + (d === today ? "border-accent" : "border-graphite/50")} />
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <button type="button" aria-label="Later days" disabled={page >= pages - 1} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} className={arrow}>
        <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      </div>
    </section>
  );
}

function TestGroup({ test, today }: { test: DayTest; today: string }) {
  const r = test.record;
  const isDone = !!r?.ended_at;
  const running = !!r && !r.ended_at;
  return (
    <section aria-labelledby="h-test">
      <GroupHead id="h-test" title="Test" meta="short and timed" />
      <div className="flex flex-wrap items-start gap-3 rounded-panel border border-line bg-surface px-4 py-4">
        <div className="min-w-0 flex-1">
          <p className="font-bold">Topic test: {test.title.replace(/^Topic test: /, "").replace(/\.$/, "")}</p>
          <p className="mt-0.5 text-[0.875rem] text-graphite">
            <b className="text-ink">Topic test</b> · {isDone ? `${r!.answers.filter((a) => a.correct).length} of ${r!.item_ids.length} right` : `up to ${TEST_MAX_ITEMS} questions`}
          </p>
          {!isDone && <p className="mt-1.5 text-[0.9375rem] text-ink/85">Your answers update your skill levels and your path.</p>}
        </div>
        <Link
          href={testHref(test)}
          className={
            "inline-flex h-9 items-center rounded-field px-3.5 text-[0.9375rem] font-bold " +
            (isDone ? "border border-rule hover:border-ink" : "bg-accent text-white hover:bg-accent-strong")
          }
        >
          {isDone ? "See report" : running ? "Continue test" : test.date > today ? "Take it early" : "Start test"}
        </Link>
      </div>
    </section>
  );
}

function Tomorrow({ byDate, date }: { byDate: Map<string, ScheduleDay>; date: string }) {
  const next = [1, 2, 3].map((n) => byDate.get(isoDay(addDays(parseDay(date), n)))).find((d) => d?.tasks.length);
  if (!next) return null;
  return (
    <section aria-labelledby="h-next">
      <GroupHead id="h-next" title={`Coming up · ${longDate(parseDay(next.date))}`} meta={mins(next.minutes)} />
      <ul className="overflow-hidden rounded-panel border border-line bg-surface">
        {next.tasks.map((t, i) => (
          <li key={i} className="border-b border-line px-4 py-3 last:border-b-0">
            <p className="font-bold">{splitTitle(t.title).text}</p>
            <p className="text-[0.875rem] text-graphite">
              <b className={t.type === "new" ? "text-accent" : "text-ink"}>
                {t.type === "new" ? "Learn" : "Revise"}
              </b>{" "}
              · {mins(t.minutes)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ComingUp({ tests }: { tests: DayTest[] }) {
  const { data } = useDashboard();
  const steps = data.plan.plan.path.filter((s) => s.status === "now" || s.status === "next").slice(0, 3);
  if (!tests.length && !steps.length) return null;
  return (
    <section aria-labelledby="up-h" className="rounded-panel border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="up-h" className="font-extrabold">
          Coming up
        </h2>
        <Link href="/dashboard/plan" className="text-[0.9375rem] font-bold text-accent">
          Open plan
        </Link>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {tests.map((t) => (
          <li key={t.test_id} className="flex gap-3 py-2.5">
            <DateBox d={parseDay(t.date)} />
            <span className="min-w-0 text-[0.9375rem]">
              <b className="block">{t.title}</b>
              <span className="text-[0.8125rem] text-graphite">
                Up to {TEST_MAX_ITEMS} questions
              </span>
            </span>
          </li>
        ))}
        {steps.map((s) => (
          <li key={s.skill_id} className="py-2.5 text-[0.9375rem]">
            <b className="block">{s.name}</b>
            <span className="text-[0.8125rem] text-graphite">{s.status === "now" ? "You're on this skill now" : "Next skill on your path"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DateBox({ d }: { d: Date }) {
  return (
    <span className="flex w-11 shrink-0 flex-col items-center rounded-field border border-line py-1 text-[0.6875rem] leading-tight font-bold text-graphite uppercase">
      {d.toLocaleDateString("en-IN", { month: "short" })}
      <b className="text-[1rem] text-ink">{d.getDate()}</b>
    </span>
  );
}
