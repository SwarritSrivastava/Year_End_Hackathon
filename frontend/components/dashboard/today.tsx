"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Schedule, ScheduleDay } from "@/lib/api";
import { summarizeDueReviews } from "@/lib/content/due-reviews";
import { ErrorNote } from "@/components/ui/states";
import {
  BedtimeSymbol,
  CheckCircleSymbol,
  ChevronLeftSymbol,
  ChevronRightSymbol,
  CircleSymbol,
  ClockSymbol,
  EventSymbol,
  ForumSymbol,
  PlaySymbol,
  QuizSymbol,
} from "@/components/ui/symbols";
import { StudioPage } from "@/components/studio/studio-page";
import { chip, pillDark, pillLight, pillOutline, roundButton } from "@/components/studio/styles";
import { testHref, useScheduledTests, type DayTest } from "@/components/tests/scheduled";
import { TEST_MAX_ITEMS } from "@/lib/mastery/scheduled-tests";
import { AskCard, PathProgress, ProfileHeader } from "./companion";
import { CapstoneCard } from "./capstone";
import { useDashboard, useScreenContext } from "./context";
import { StudyCard, TaskCard, taskKey, useTaskChecks } from "./day-tasks";
import { DiagnosticBanner } from "./diagnostic-banner";
import { addDays, isoDay, longDate, mins, parseDay } from "./format";
import { StudioSkeleton } from "./page-bits";
import { StudyNotes } from "./study-notes";
import { taskName, useSchedule } from "./use-schedule";

const WINDOW = 7;
const arrow = roundButton + " disabled:cursor-default disabled:opacity-40";

const fullDate = (d: Date) => longDate(d).replace(/^(\w+) (\d+) (\w+)$/, "$1, $2 $3");
const chipDate = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
const testName = (t: DayTest) => t.title.replace(/^Topic test: /, "").replace(/\.$/, "");

export function TodayScreen() {
  const schedule = useSchedule();
  const checks = useTaskChecks();
  const today = isoDay(new Date());
  const [picked, setPicked] = useState<string | null>(null);

  if (schedule.error)
    return (
      <StudioPage>
        <ErrorNote message={schedule.error} onRetry={schedule.retry} />
      </StudioPage>
    );
  if (!schedule.data) return <StudioSkeleton title="Today" />;
  return <TodayView s={schedule.data} date={picked ?? today} today={today} onPick={setPicked} checks={checks} />;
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
  const { data, studentId, chatOpen, openChat } = useDashboard();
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

  const [page, setPage] = useState(0);
  useEffect(() => setPage(Math.floor(Math.max(0, stripDays.indexOf(date)) / WINDOW)), [date, stripDays]);
  const pages = Math.max(1, Math.ceil(stripDays.length / WINDOW));

  const tasks = day.tasks.map((t, i) => ({ t, key: taskKey(day.date, t, i) }));
  const left = tasks.filter(({ key }) => !checks.done.has(key));
  const dueReviews = isToday ? summarizeDueReviews(tasks, checks.done) : null;
  const leftMin = left.reduce((a, { t }) => a + t.minutes, 0);
  const path = data.plan.plan.path;
  const step = path.find((p) => p.status === "now");
  const testLeft = !!dayTest && !dayTest.record?.ended_at;
  const restDay = !(day.study_day || day.tasks.length);

  useScreenContext({
    screen: isToday ? "the Today screen" : `the day view for ${date}`,
    topic: left[0] ? taskName(left[0].t.title) : undefined,
    facts: [
      `date shown: ${longDate(parseDay(date))}`,
      `available per study day: ${s.minutes_per_study_day} min`,
      ...day.tasks.map((t) => `task (${t.type}, ${t.minutes} min): ${t.title}. Why: ${t.reason}`),
      ...(dayTest ? [`topic test on this day: ${dayTest.title}${dayTest.record?.ended_at ? " (already taken)" : ""}`] : []),
    ].join("\n"),
    suggestions: day.tasks.length
      ? [
          "Explain the first topic on my list in simple words",
          `How do I get through today's ${mins(day.minutes)} in one sitting?`,
          "What happens if I skip a day?",
        ]
      : ["Nothing is planned today. What could I do instead?", "How does the planner decide my daily tasks?"],
  });

  const weekday = parseDay(date).toLocaleDateString("en-IN", { weekday: "long" });
  const allDone = tasks.length > 0 && !left.length && !testLeft;
  const [line1, line2] = restDay && !dayTest
    ? ["Enjoy your", isToday ? "rest day" : `${weekday} off`]
    : allDone
      ? ["You’re done", isToday ? "for today" : `for ${weekday}`]
      : isToday
        ? ["Invest in your", "study today"]
        : ["Your study plan", `for ${weekday}`];
  const time = left.length ? `${mins(leftMin)} left` : testLeft ? "Test to take" : tasks.length ? "All done" : "Nothing due";

  const upcoming = tests.tests.filter((t) => t.date > date && !t.record?.ended_at).slice(0, dayTest ? 1 : 2);
  const doneLast = [...left, ...tasks.filter(({ key }) => checks.done.has(key))];

  return (
    <StudioPage
      companionLabel={`${data.overview.name}: profile and study notes`}
      companion={
        <>
          <ProfileHeader />
          <PathProgress />
          <StudyNotes key={studentId} studentId={studentId} />
          <AskCard />
          <NextSkills />
        </>
      }
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-label text-graphite tabular-nums">
            {fullDate(parseDay(date))}
            {step && ` · Step ${step.order} of ${path.length}`}
          </p>
          <h1 className="mt-1 text-display-sm sm:text-display">
            {line1}
            <br />
            {line2}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isToday && (
            <button type="button" onClick={() => onPick(today)} className={pillOutline}>
              Back to today
            </button>
          )}
          <div role="group" aria-label="Move the seven-day strip" className="flex gap-1">
            <button type="button" aria-label="Earlier days" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} className={arrow}>
              <ChevronLeftSymbol />
            </button>
            <button type="button" aria-label="Later days" disabled={page >= pages - 1} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} className={arrow}>
              <ChevronRightSymbol />
            </button>
          </div>
          <span className="inline-flex min-h-11 items-center gap-1 rounded-full border border-line bg-surface px-4 text-label tabular-nums">
            <ClockSymbol className="size-[18px] text-graphite" />
            {time}
          </span>
          {!chatOpen && (
            <button type="button" onClick={() => openChat()} aria-controls="buddy-panel" className={pillDark + " max-lg:hidden"}>
              <ForumSymbol className="size-[18px]" />
              Ask Manabi
            </button>
          )}
        </div>
      </header>

      {isToday && <DiagnosticBanner studentId={studentId} />}

      <DayStrip compact={chatOpen} days={stripDays.slice(page * WINDOW, page * WINDOW + WINDOW)} byDate={byDate} tests={tests.byDate} selected={date} today={today} onPick={onPick} done={checks.done} />

      {checks.error && <ErrorNote message={checks.error} />}

      {dueReviews && (
        <section aria-labelledby="review-heading" className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-line bg-sage-container p-5 text-on-sage">
          <div>
            <h2 id="review-heading" className="text-headline-sm">Spaced reviews due</h2>
            <p className="mt-1 text-body-sm">{dueReviews.count} {dueReviews.count === 1 ? "review" : "reviews"} today · {mins(dueReviews.minutes)}</p>
          </div>
          <a href="#due-reviews" className={pillDark}>Review now</a>
        </section>
      )}

      <section aria-labelledby="day-plan" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="day-plan" className="text-headline-sm">
            {isToday ? "Today’s study plan" : `Study plan for ${weekday}`}
          </h2>
          <span className="text-label text-graphite">{data.overview.goal_name} path</span>
        </div>
        {!tasks.length && !dayTest && <p className="text-body-sm text-graphite">{restDay ? "Rest day. No tasks are due." : "No tasks are planned for this day."}</p>}
        <div className="grid items-stretch gap-4 md:grid-cols-2">
          {doneLast.map(({ t, key }) => (
            <TaskCard key={key} id={key === dueReviews?.firstKey ? "due-reviews" : undefined} t={t} k={key} done={checks.done.has(key)} next={key === left[0]?.key} onToggle={(k) => void checks.toggle(k)} />
          ))}
          {dayTest && <TestCard test={dayTest} today={today} due />}
          {upcoming.map((t) => (
            <TestCard key={t.test_id} test={t} today={today} />
          ))}
        </div>
      </section>

      {restDay && <NextStudyDay byDate={byDate} date={date} />}

      {isToday && <CapstoneCard />}

      {isToday && (
        <Link href="/dashboard/coaching" className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-line bg-surface p-4 hover:border-rule">
          <span>
            <span className="block text-label-lg">Two names, one list?</span>
            <span className="block text-body-sm text-graphite">Try a Python question and get coaching in English, Hindi or Tamil.</span>
          </span>
          <span className="text-label">
            Guided practice <span aria-hidden>→</span>
          </span>
        </Link>
      )}
    </StudioPage>
  );
}

function DayStrip({
  compact,
  days,
  byDate,
  tests,
  selected,
  today,
  onPick,
  done,
}: {
  compact: boolean;
  days: string[];
  byDate: Map<string, ScheduleDay>;
  tests: Map<string, DayTest>;
  selected: string;
  today: string;
  onPick: (d: string) => void;
  done: Set<string>;
}) {
  return (
    <section aria-label="Seven-day study schedule">
      <ol className={"no-scrollbar -m-1 flex overflow-x-auto p-1 lg:flex-wrap " + (compact ? "gap-1" : "gap-2")}>
        {days.map((d) => {
          const day = byDate.get(d);
          const test = tests.get(d);
          const has = !!day?.tasks.length;
          const testDue = !!test && !test.record?.ended_at;
          const allDone = (has || !!test) && !testDue && (day?.tasks ?? []).every((t, i) => done.has(taskKey(d, t, i)));
          const active = d === selected;
          const rest = !has && !test && !day?.study_day;
          const Icon = allDone ? CheckCircleSymbol : d === today && !rest ? PlaySymbol : testDue ? QuizSymbol : rest ? BedtimeSymbol : CircleSymbol;
          const tint = active ? "" : allDone ? "text-success" : testDue && d !== today ? "text-warning" : "";
          const suffix = d === today ? " · Today" : testDue ? " · Test" : rest ? " · Rest" : "";
          const dt = parseDay(d);
          const state = [has && !allDone ? `${mins(day!.minutes)} planned` : "", testDue ? "topic test" : "", allDone ? "all done" : "", rest ? "rest day" : ""].filter(Boolean).join(", ");
          return (
            <li key={d} className="shrink-0">
              <button
                type="button"
                onClick={() => onPick(d)}
                aria-current={active ? "date" : undefined}
                aria-label={`${longDate(dt)}${d === today ? ", today" : ""}${state ? `: ${state}` : ""}`}
                className={
                  "inline-flex min-h-11 items-center gap-1 rounded-full text-label whitespace-nowrap tabular-nums " +
                  (compact ? "px-3 " : "px-4 ") +
                  (active ? "bg-ink text-white" : "bg-panel hover:bg-panel-hover " + (rest ? "text-graphite" : "text-ink"))
                }
              >
                <Icon className={"size-4 " + tint} />
                {dt.toLocaleDateString("en-IN", { weekday: "short" })} {dt.getDate()}
                {suffix}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function TestCard({ test, today, due = false }: { test: DayTest; today: string; due?: boolean }) {
  const r = test.record;
  const isDone = !!r?.ended_at;
  const running = !!r && !r.ended_at;
  return (
    <StudyCard
      tone={isDone ? "bg-pastel-mint" : "bg-pastel-lavender"}
      title={`Topic test: ${testName(test)}`}
      chips={
        <>
          <span className={chip}>
            {isDone ? <CheckCircleSymbol className="size-[15px] text-success" /> : <QuizSymbol className="size-[15px]" />}
            {isDone ? "Completed · Test" : "Scheduled test"}
          </span>
          <span className={chip + " shrink-0 tabular-nums"}>{chipDate(parseDay(test.date))}</span>
        </>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {due ? (
            <Link href={testHref(test)} className={isDone ? pillLight : pillDark}>
              {isDone ? "See report" : running ? "Continue test" : test.date > today ? "Take it early" : "Start test"}
            </Link>
          ) : (
            <span className={chip}>
              <EventSymbol className="size-3.5" />
              Upcoming
            </span>
          )}
          <span className="text-label-sm tabular-nums">
            {isDone ? `${r!.answers.filter((a) => a.correct).length} of ${r!.item_ids.length} right` : `Up to ${TEST_MAX_ITEMS} questions`}
          </span>
        </div>
      }
    >
      {!isDone && <p className="mt-1 text-body-sm">Your answers update your skill levels and your path.</p>}
    </StudyCard>
  );
}

function NextStudyDay({ byDate, date }: { byDate: Map<string, ScheduleDay>; date: string }) {
  const next = [1, 2, 3].map((n) => byDate.get(isoDay(addDays(parseDay(date), n)))).find((d) => d?.tasks.length);
  if (!next) return null;
  return (
    <section aria-labelledby="h-next" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="h-next" className="text-headline-sm">
          Coming up · {fullDate(parseDay(next.date))}
        </h2>
        <span className="text-label text-graphite">{mins(next.minutes)}</span>
      </div>
      <ul className="divide-y divide-line rounded-panel border border-line bg-surface px-4">
        {next.tasks.map((t, i) => (
          <li key={i} className="py-3">
            <p className="text-label-lg">{taskName(t.title)}</p>
            <p className="text-body-sm text-graphite">
              {t.type === "new" ? "Lesson" : "Revision"} · {mins(t.minutes)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function NextSkills() {
  const { data } = useDashboard();
  const steps = data.plan.plan.path.filter((s) => s.status === "now" || s.status === "next").slice(0, 3);
  if (!steps.length) return null;
  return (
    <section aria-labelledby="up-h" className="rounded-panel border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="up-h" className="text-headline-sm">
          On your path
        </h2>
        <Link href="/dashboard/plan" className="text-label underline underline-offset-4">
          Open plan
        </Link>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {steps.map((s) => (
          <li key={s.skill_id} className="py-2">
            <p className="text-label">{s.name}</p>
            <p className="text-body-sm text-graphite">{s.status === "now" ? "You’re on this skill now" : "Next skill on your path"}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
