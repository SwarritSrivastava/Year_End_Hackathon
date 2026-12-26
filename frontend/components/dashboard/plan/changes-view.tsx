"use client";

import { useState } from "react";
import { dashboardApi } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ErrorNote, Loading } from "@/components/ui/states";
import { ChevronIcon } from "@/components/ui/icons";
import { useDashboard, useScreenContext } from "../context";
import { DiffView } from "../page-bits";
import { pct, stamp, triggerLabel } from "../format";

export function ChangesView() {
  const { studentId, data } = useDashboard();
  const versions = useAsync(
    () => dashboardApi.getVersions(studentId),
    [studentId, data.plan.version],
  );
  const [open, setOpen] = useState<Set<number>>(
    () => new Set([data.plan.version]),
  );
  const toggle = (n: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  useScreenContext({
    screen: "My plan, changes",
    facts: (versions.data ?? [])
      .map(
        (v) =>
          `version ${v.version} (${v.trigger}, readiness ${pct(v.readiness)}): ${v.diff?.reasons.join(" ") ?? "first plan"}`,
      )
      .join("\n"),
    suggestions: [
      "Why did my plan change last time?",
      "What would make my readiness go up fastest?",
      "What happens if I do badly in the next test?",
    ],
  });

  const list = [...(versions.data ?? [])].reverse();
  return (
    <div>
      <section aria-labelledby="ver-h">
        <h2 id="ver-h" className="text-headline">
          Plan versions
        </h2>
        <p className="mt-1 text-body-sm text-graphite">
          A new version is saved every time something changes the plan. Newest
          first. Open a version to see what changed.
        </p>
        {versions.loading && <Loading label="Loading versions…" />}
        {versions.error && (
          <ErrorNote message={versions.error} onRetry={versions.retry} />
        )}
        <ol className="mt-4 space-y-2">
          {list.map((v) => {
            const isOpen = open.has(v.version);
            return (
              <li
                key={v.version}
                className="rounded-panel bg-surface border border-line"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`ver-${v.version}`}
                  onClick={() => toggle(v.version)}
                  className="flex w-full items-center gap-3 rounded-panel px-4 py-3 text-left hover:bg-chalk focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <ChevronIcon
                    className={
                      "size-5 shrink-0 text-graphite transition-transform " +
                      (isOpen ? "-rotate-90" : "rotate-90")
                    }
                  />
                  <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span>
                      <span className="font-extrabold">
                        Version {v.version}
                      </span>
                      <span className="ml-2">{triggerLabel(v.trigger)}</span>
                      {v.version === data.plan.version && (
                        <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-[0.8125rem] font-bold text-white">
                          Current
                        </span>
                      )}
                    </span>
                    <span className="text-graphite">
                      {stamp(v.created_at)}, readiness {pct(v.readiness)}
                    </span>
                  </span>
                </button>
                {isOpen && (
                  <div
                    id={`ver-${v.version}`}
                    className="border-t border-rule px-4 py-4"
                  >
                    {v.diff ? (
                      <DiffView diff={v.diff} skills={data.skills} />
                    ) : (
                      <p className="text-graphite">
                        The first plan; nothing to compare with.
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
