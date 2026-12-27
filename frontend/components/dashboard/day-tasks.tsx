"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { dashboardApi, type ScheduleTask } from "@/lib/api";
import { chip, pillDark, pillLight } from "@/components/studio/styles";
import { BookSymbol, CheckCircleSymbol, CircleSymbol, CodeSymbol, HistorySymbol } from "@/components/ui/symbols";
import { useDashboard } from "./context";
import { mins } from "./format";
import { friendlyReason, isLevelCheck, splitTitle, taskName } from "./use-schedule";
import { ResourceLinks } from "./resource-links";
import { LearnBody, useLearn } from "./learn-panel";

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

export function StudyCard({
  tone,
  chips,
  title,
  children,
  footer,
  wide = false,
  id,
}: {
  tone: string;
  chips: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  footer: React.ReactNode;
  wide?: boolean;
  id?: string;
}) {
  return (
    <article id={id} tabIndex={id ? -1 : undefined} className={`flex h-full scroll-mt-24 flex-col justify-between gap-4 rounded-card p-6 ${tone} ${wide ? "md:col-span-2" : ""}`}>
      <div className="flex items-center justify-between gap-2">{chips}</div>
      <div className="min-w-0">
        <h3 className="text-headline text-balance break-words">{title}</h3>
        {children}
      </div>
      {footer}
    </article>
  );
}

export function TaskCard({ t, k, done, next, onToggle, id }: { t: ScheduleTask; k: string; done: boolean; next: boolean; onToggle: (key: string) => void; id?: string }) {
  const { skill, text } = splitTitle(t.title);
  const learn = useLearn(t.skill_id, t.topic_id, text);
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const check = isLevelCheck(t.title);
  const kind = check ? "Level check" : t.type === "new" ? "Lesson" : "Revision";
  const tone = done ? "bg-pastel-mint" : t.type === "new" && !check ? "bg-pastel-rose" : "bg-pastel-peach";
  const KindIcon = done ? CheckCircleSymbol : check ? CodeSymbol : t.type === "new" ? BookSymbol : HistorySymbol;
  const hasBody = !!learn.topic || (!done && learn.tasks.length > 0);
  const label = learn.topic ? (done || t.type === "revision" ? "Review lesson" : "Start lesson") : "Open written task";
  const button = next && !done ? pillDark : pillLight;
  const detail = [check ? "" : skill, learn.topic ? `${learn.topic.questions.length} self-check questions` : ""].filter(Boolean).join(" · ");

  return (
    <StudyCard
      id={id}
      tone={tone}
      wide={open}
      title={taskName(t.title)}
      chips={
        <>
          <span className={chip}>
            <KindIcon className={"size-[15px] " + (done ? "text-success" : "")} />
            {done ? `Completed · ${kind}` : next ? `Up next · ${kind}` : kind}
          </span>
          <span className={chip + " shrink-0 font-mono tabular-nums"}>{mins(t.minutes)}</span>
        </>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-2">
              {check && !done && (
                <Link href={`/dashboard/practice?skill=${encodeURIComponent(t.skill_id)}`} className={button}>
                  Start check
                </Link>
              )}
              {hasBody && (
                <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((o) => !o)} className={check && !done ? pillLight : button}>
                  {open ? "Close" : label}
                </button>
              )}
            </div>
            <button type="button" role="checkbox" aria-checked={done} aria-label={`Done: ${taskName(t.title)}`} onClick={() => onToggle(k)} className="-mr-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-label-sm hover:bg-surface/60">
              {done ? <CheckCircleSymbol className="size-[18px] text-success" /> : <CircleSymbol className="size-[18px]" />}
              {done ? "Done" : "Mark done"}
            </button>
          </div>
          {open && (
            <div id={bodyId} className="space-y-5 rounded-panel bg-surface p-4 sm:p-6">
              <LearnBody topic={learn.topic} tasks={learn.tasks} />
            </div>
          )}
        </>
      }
    >
      {detail && <p className="mt-1 text-body-sm">{detail}</p>}
      {!done && t.reason && <p className="mt-1 text-body-sm">{friendlyReason(t.reason)}</p>}
      {t.resources && t.resources.length > 0 && (
        <details className="mt-2 text-body-sm">
          <summary className="w-fit font-semibold underline underline-offset-4">
            {t.resources.length} free {t.resources.length === 1 ? "resource" : "resources"}
          </summary>
          <ResourceLinks resources={t.resources} compact className="mt-2" />
        </details>
      )}
    </StudyCard>
  );
}
