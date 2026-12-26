"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { dashboardApi, type ScheduleDay, type ScheduleTask } from "@/lib/api";
import { CheckIcon } from "@/components/ui/icons";
import { useDashboard } from "./context";
import { mins } from "./format";
import { friendlyReason, splitTitle } from "./use-schedule";
import { ResourceLinks } from "./resource-links";
import { LearnPanel } from "./learn-panel";

export const taskKey = (date: string, t: ScheduleTask, i: number) => `${date}:${t.item_id}:${i}`;

export function useTaskChecks() {
  const { studentId } = useDashboard();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    dashboardApi.getTaskChecks(studentId).then(
      (keys) => alive && setDone(new Set(keys)),
      () => alive && setError("Ticks couldn't be loaded; new ticks may not be saved."),
    );
    return () => {
      alive = false;
    };
  }, [studentId]);

  const toggle = useCallback(
    async (key: string) => {
      const on = !done.has(key);
      setDone((s) => {
        const n = new Set(s);
        if (on) n.add(key);
        else n.delete(key);
        return n;
      });
      try {
        await dashboardApi.setTaskCheck(studentId, key, on);
        setError(null);
      } catch {
        setDone((s) => {
          const n = new Set(s);
          if (on) n.delete(key);
          else n.add(key);
          return n;
        });
        setError("That tick wasn't saved. Check the connection and try again.");
      }
    },
    [done, studentId],
  );

  return { done, toggle, error };
}

type Group = { id: "new" | "revision"; title: string; tasks: { t: ScheduleTask; i: number }[] };

export function DayTasks({ day, done, onToggle, testGroup }: { day: ScheduleDay; done: Set<string>; onToggle: (key: string) => void; testGroup?: React.ReactNode }) {
  const all = day.tasks.map((t, i) => ({ t, i }));
  const groups: Group[] = [
    { id: "new", title: "New today", tasks: all.filter(({ t }) => t.type === "new") },
    { id: "revision", title: "Revision", tasks: all.filter(({ t }) => t.type === "revision") },
  ];

  return (
    <div className="space-y-7">
      {groups
        .filter((g) => g.tasks.length)
        .map((g) => {
          const total = g.tasks.reduce((a, { t }) => a + t.minutes, 0);
          const finished = g.tasks.filter(({ t, i }) => done.has(taskKey(day.date, t, i))).length;
          return (
            <section key={g.id} aria-labelledby={`h-${g.id}`}>
              <GroupHead id={`h-${g.id}`} title={g.title} meta={`${mins(total)} · ${finished} of ${g.tasks.length} done`} />
              <ul className="overflow-hidden rounded-panel border border-line bg-surface">
                {g.tasks.map(({ t, i }) => {
                  const key = taskKey(day.date, t, i);
                  return <TaskRow key={key} t={t} k={key} done={done.has(key)} onToggle={onToggle} kind={g.id} />;
                })}
              </ul>
            </section>
          );
        })}
      {testGroup}
    </div>
  );
}

export function GroupHead({ id, title, meta }: { id: string; title: string; meta?: string }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-3 border-b border-line pb-2">
      <h2 id={id} className="text-[0.8125rem] font-extrabold tracking-[0.06em] uppercase">
        {title}
      </h2>
      {meta && <p className="text-[0.875rem] text-graphite">{meta}</p>}
    </div>
  );
}

function TaskRow({ t, k, done: isDone, onToggle, kind }: { t: ScheduleTask; k: string; done: boolean; onToggle: (key: string) => void; kind: Group["id"] }) {
  const { skill, text } = splitTitle(t.title);
  const label = kind === "new" ? "Learn" : "Revise";
  return (
    <li className="flex gap-3 border-b border-line px-4 py-4 last:border-b-0">
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={`Done: ${text}`}
        onClick={() => onToggle(k)}
        className={`mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] ${isDone ? "border-ink bg-ink text-white" : "border-graphite/60 bg-surface hover:border-ink"}`}
      >
        {isDone && <CheckIcon className="size-4" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={"font-bold " + (isDone ? "text-graphite line-through decoration-graphite/60" : "")}>{text}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.875rem] text-graphite">
          <span className={"font-bold " + (kind === "new" ? "text-accent" : "text-ink")}>{label}</span>
          <span>
            {mins(t.minutes)}
            {skill ? ` · ${skill}` : ""}
          </span>
        </p>
        {!isDone && t.reason && <p className="mt-1.5 text-[0.9375rem] text-ink/85">{friendlyReason(t.reason)}</p>}
        {/short level check/i.test(t.title) && !isDone && (
          <Link
            href={`/dashboard/practice?skill=${encodeURIComponent(t.skill_id)}`}
            className="mt-2 inline-flex h-9 items-center rounded-field bg-accent px-3.5 text-[0.9375rem] font-bold text-white hover:bg-accent-strong"
          >
            Start check
          </Link>
        )}
        {t.resources && t.resources.length > 0 && <ResourceLinks resources={t.resources} compact className="mt-2" />}
        <LearnPanel skillId={t.skill_id} topicId={t.topic_id} taskTitle={text} done={isDone} />
      </div>
    </li>
  );
}
