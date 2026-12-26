"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { StudioPage } from "@/components/studio/studio-page";
import { useDashboard } from "../context";
import { ChangesView } from "./changes-view";
import { PathView } from "./path-view";
import { PlanCompanion } from "./plan-companion";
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
    <StudioPage companionLabel="Plan changes and summary" companion={<PlanCompanion />}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-label text-graphite">
            {data.overview.goal_name} path · {data.overview.hours_per_week} {data.overview.hours_per_week === 1 ? "hr" : "hrs"} / week
          </p>
          <h1 className="mt-1 text-display-sm sm:text-display">Your study plan</h1>
        </div>
        <div role="tablist" aria-label="Plan views" className="flex items-center gap-1 rounded-full border border-line bg-panel p-1">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              id={`plan-tab-${v.id}`}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              aria-controls="plan-view"
              onClick={() => go(v.id)}
              className={"min-h-10 rounded-full px-4 text-label whitespace-nowrap " + (view === v.id ? "bg-ink text-white" : "text-ink hover:bg-surface")}
            >
              {v.label}
            </button>
          ))}
        </div>
      </header>
      <div id="plan-view" role="tabpanel" aria-labelledby={`plan-tab-${view}`}>
        {view === "path" && <PathView />}
        {view === "week" && <WeekView />}
        {view === "changes" && <ChangesView />}
      </div>
    </StudioPage>
  );
}
