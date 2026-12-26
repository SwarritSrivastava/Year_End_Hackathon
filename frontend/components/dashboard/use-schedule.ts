"use client";

import { dashboardApi } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { useDashboard } from "./context";
import { addDays, isoDay, mondayOf, parseDay } from "./format";

export const SCHEDULE_DAYS = 56;

export function scheduleStart(planStart: string, today = new Date()) {
  const ps = parseDay(planStart);
  return today >= ps && today < addDays(ps, SCHEDULE_DAYS) ? isoDay(ps) : isoDay(mondayOf(today));
}

export function useSchedule() {
  const { studentId, data } = useDashboard();
  const start = scheduleStart(data.overview.plan_start);
  return useAsync(() => dashboardApi.getSchedule(studentId, start, SCHEDULE_DAYS), [studentId, start, data.plan.version, data.overview.hours_per_week]);
}

export function splitTitle(title: string) {
  const t = title.replace(/^Review:\s*/, "");
  const i = t.indexOf(": ");
  return {
    skill: i > 0 ? t.slice(0, i) : "",
    text: (i > 0 ? t.slice(i + 2) : t).replace(/\s*\(part\)\s*$/, " (continues next session)").trim(),
  };
}

export const isLevelCheck = (title: string) => /short level check/i.test(title);

export function taskName(title: string) {
  const { skill, text } = splitTitle(title);
  return isLevelCheck(title) && skill ? `Level check: ${skill}` : text;
}

export function friendlyReason(reason: string) {
  const m = /Spaced repetition: day \+(\d+) after first study on (\d{4}-\d{2}-\d{2})/.exec(reason);
  if (m) {
    const d = parseDay(m[2]).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
    return `Spaced review, ${m[1]} day${m[1] === "1" ? "" : "s"} after you first studied it (${d}). Short reviews like this make it stick.`;
  }
  return reason
    .replace(/New material \(foundation\) for (.+)\./, "You are below the level your goal needs in $1, so this builds the base.")
    .replace(/New material \(assess\) for (.+)\./, "We have little evidence on $1 yet; a short check tells the plan where you stand.")
    .replace(/New material \(practice\) for (.+)\./, "You know the basics of $1; practice moves it to the goal level.");
}
