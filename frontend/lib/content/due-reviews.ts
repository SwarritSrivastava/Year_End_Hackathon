import type { ScheduleTask } from "@/lib/api";

type ScheduledTask = { key: string; t: Pick<ScheduleTask, "type" | "minutes"> };

export function summarizeDueReviews(tasks: readonly ScheduledTask[], done: ReadonlySet<string>) {
  const reviews = tasks.filter(({ key, t }) => t.type === "revision" && !done.has(key));
  if (!reviews.length) return null;
  return {
    firstKey: reviews[0].key,
    count: reviews.length,
    minutes: reviews.reduce((total, { t }) => total + t.minutes, 0),
  };
}
