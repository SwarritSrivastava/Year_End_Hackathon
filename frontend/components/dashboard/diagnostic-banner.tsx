"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { model } from "@/lib/mastery/client";
import { C } from "@/lib/mastery/engine";
import { clock } from "@/components/tests/timers";

type State = { kind: "start" } | { kind: "paused"; answered: number; leftSec: number } | null;

export function DiagnosticBanner({ studentId }: { studentId: string }) {
  const [st, setSt] = useState<State>(null);
  useEffect(() => {
    let alive = true;
    model(studentId, { create: false })
      .then((m) => {
        if (!alive || !m) return;
        const d = m.state.diagnostic;
        if (d.status === "none") setSt({ kind: "start" });
        else if (d.status === "active") {
          let spent = 0;
          try {
            spent = Number(JSON.parse(localStorage.getItem(`lb.diag.clock.${d.session_id}`) || "{}").total) || 0;
          } catch {}
          setSt({ kind: "paused", answered: d.answered, leftSec: Math.max(0, C.DIAG_BUDGET_SEC - spent) });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [studentId]);

  if (!st) return null;
  const paused = st.kind === "paused";
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-panel border border-line border-l-[3px] border-l-accent bg-surface px-5 py-4">
      <div>
        <p className="font-bold">{paused ? "Your starting test is paused" : "Take your starting test"}</p>
        <p className="mt-0.5 text-[0.9375rem] text-graphite">
          {paused
            ? `${st.answered} answered · ${clock(st.leftSec)} left`
            : `About ${Math.round(C.DIAG_BUDGET_SEC / 60)} minutes. Your plan starts at your level.`}
        </p>
      </div>
      <Link href="/diagnostic" className="inline-flex h-10 items-center rounded-field bg-accent px-4 font-bold text-white hover:bg-accent-strong">
        {paused ? "Continue the test" : "Start the test"}
      </Link>
    </div>
  );
}
