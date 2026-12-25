"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDashboard } from "../context";
import { stamp, triggerLabel } from "../format";
import { PageHeader } from "../page-bits";
import { ChangesView } from "./changes-view";
import { PathView } from "./path-view";
import { WeekView } from "./week-view";

const VIEWS = [
  { id: "path", label: "Skill path" },
  { id: "week", label: "Week" },
  { id: "changes", label: "Changes" },
] as const;
type View = (typeof VIEWS)[number]["id"];

export function PlanScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { data } = useDashboard();
  const view = VIEWS.find((v) => v.id === params.get("view"))?.id ?? "path";

  const go = (v: View) => router.replace(v === "path" ? pathname : `${pathname}?view=${v}`, { scroll: false });

  return (
    <div>
      <PageHeader title="Plan" subtitle={`Updated ${stamp(data.plan.created_at)} · ${triggerLabel(data.plan.trigger).toLowerCase()}`} />
      <div role="tablist" aria-label="Plan view" className="no-scrollbar mt-6 flex gap-1 overflow-x-auto border-b border-line">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={view === v.id}
            onClick={() => go(v.id)}
            className={
              "-mb-px h-11 shrink-0 border-b-2 px-3 text-[0.9375rem] font-bold whitespace-nowrap sm:px-4 " +
              (view === v.id ? "border-accent text-ink" : "border-transparent text-graphite hover:text-ink")
            }
          >
            {v.label}
          </button>
        ))}
      </div>
      <div className="mt-6" role="tabpanel">
        {view === "path" && <PathView />}
        {view === "week" && <WeekView />}
        {view === "changes" && <ChangesView />}
      </div>
    </div>
  );
}
