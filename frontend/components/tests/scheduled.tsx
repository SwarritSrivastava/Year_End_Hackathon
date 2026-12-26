"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { Schedule } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import * as T from "@/lib/mastery/scheduled-tests";
import { useDashboard } from "@/components/dashboard/context";
import { isoDay, parseDay, shortDate } from "@/components/dashboard/format";

export type DayTest = T.PlannedTest & { record: T.TestRecord | null };

export function testHref(t: Pick<T.PlannedTest, "test_id" | "skill_ids" | "title">) {
  const q = new URLSearchParams({ id: t.test_id, skills: t.skill_ids.join(","), title: t.title });
  return `/test?${q}`;
}

export function useScheduledTests(schedule: Schedule | null) {
  const { studentId, data } = useDashboard();
  const q = useAsync(async () => {
    if (!schedule) return null;
    const { records, bank } = await T.loadRecords(studentId);
    const names: Record<string, string> = { ...Object.fromEntries(Object.entries(bank.skills).map(([k, v]) => [k, v.name])), ...data.skills };
    return { planned: T.planTests(schedule, T.testableSkills(bank), names), records };
  }, [studentId, schedule, data.skills]);
  return useMemo(() => {
    const tests: DayTest[] = (q.data?.planned ?? []).map((t) => ({ ...t, record: q.data!.records.get(t.test_id) ?? null }));
    return { tests, byDate: new Map(tests.map((t) => [t.date, t])), loading: q.loading };
  }, [q.data, q.loading]);
}

const score = (r: T.TestRecord) => `${r.answers.filter((a) => a.correct).length} of ${r.item_ids.length}`;

export function TestStrip({ schedule }: { schedule: Schedule | null }) {
  const { tests } = useScheduledTests(schedule);
  const today = isoDay(new Date());
  if (!tests.length) return null;
  return (
    <section aria-labelledby="tests-strip" className="rounded-panel border border-line bg-surface p-5">
      <h2 id="tests-strip" className="text-headline-sm">
        Topic tests in this plan
      </h2>
      <p className="mt-1 text-body-sm text-graphite">
        A short timed test when you finish a topic. Your answers update your path.
      </p>
      <ul className="mt-3 divide-y divide-line">
        {tests.map((t) => (
          <li key={t.test_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
            <span className="w-full shrink-0 sm:w-28 text-[0.9375rem] text-graphite">{shortDate(parseDay(t.date))}</span>
            <span className="min-w-0 flex-1 font-bold">{t.title}</span>
            {t.record?.ended_at ? (
              <Link href={testHref(t)} className="text-[0.9375rem] font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
                {score(t.record)} right
              </Link>
            ) : t.date <= today ? (
              <Link href={testHref(t)} className="text-[0.9375rem] font-bold text-accent underline underline-offset-4">
                {t.date === today ? "Today: start" : "Not taken: start"}
              </Link>
            ) : (
              <span className="text-[0.9375rem] text-graphite">Planned</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
