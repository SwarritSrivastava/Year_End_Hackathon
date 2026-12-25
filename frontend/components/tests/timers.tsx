"use client";

import { useEffect, useState } from "react";

export function useNow(active = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export function clock(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function aim(sec: number) {
  return sec < 90 ? `${Math.round(sec)} s` : `${Math.round((sec / 60) * 2) / 2} min`;
}

export function Countdown({ leftSec, totalSec, label = "Time left" }: { leftSec: number; totalSec: number; label?: string }) {
  const left = Math.max(0, leftSec);
  const low = left <= 60;
  const share = totalSec > 0 ? Math.min(1, left / totalSec) : 0;
  return (
    <div className="mt-3">
      <p className="flex items-baseline justify-between gap-3">
        <span className="text-[0.9375rem] text-graphite">{label}</span>
        <span
          role="timer"
          aria-label={`${label}: ${Math.floor(left / 60)} minutes ${Math.round(left % 60)} seconds`}
          className={"font-mono text-[1.375rem] font-bold tabular-nums " + (low ? "text-accent" : "text-ink")}
        >
          {clock(left)}
        </span>
      </p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-rule" aria-hidden>
        <div className={"h-full transition-[width] duration-1000 ease-linear " + (low ? "bg-accent" : "bg-ink")} style={{ width: `${share * 100}%` }} />
      </div>
      {low && left > 0 && (
        <p className="mt-1 text-[0.8125rem] font-bold text-accent" aria-live="assertive">
          Less than a minute left
        </p>
      )}
    </div>
  );
}

export function QuestionTimer({ sinceMs, expectedSec, now }: { sinceMs: number; expectedSec?: number | null; now: number }) {
  const spent = Math.max(0, (now - sinceMs) / 1000);
  const exp = expectedSec ?? 0;
  const slow = exp > 0 && spent >= exp * 2;
  const over = exp > 0 && spent > exp;
  return (
    <span
      className={
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.8125rem] font-bold tabular-nums " +
        (slow ? "border-accent text-accent" : over ? "border-ink text-ink" : "border-rule text-graphite")
      }
      title={exp ? `Most students answer this in about ${aim(exp)}.` : undefined}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2M9 2h6" strokeLinecap="round" />
      </svg>
      <span>
        This question <span className="font-mono">{clock(spent)}</span>
        {exp > 0 && <span className="font-normal text-graphite"> · aim {aim(exp)}</span>}
      </span>
    </span>
  );
}

export function SlowNote({ sinceMs, expectedSec, now }: { sinceMs: number; expectedSec?: number | null; now: number }) {
  const exp = expectedSec ?? 0;
  if (!exp || (now - sinceMs) / 1000 < exp * 2) return null;
  return (
    <p className="mt-3 text-[0.875rem] text-graphite">
      Taking longer than usual is fine. A right answer still counts; it just counts a little less than a quick one.
    </p>
  );
}

export const SPEED_EXPLAINER =
  "Every question has an expected time. A right answer in under half of it counts a little more for that skill; one that " +
  "took more than twice as long counts a little less, and a wrong answer after a long struggle counts a little more " +
  "against it. Speed never turns a wrong answer into a right one, and a question you reopened (reload or pause) gets no " +
  "speed bonus. Time is measured by the server.";
