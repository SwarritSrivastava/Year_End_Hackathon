import type { Ref } from "react";
import type { PlanDiff } from "@/lib/api";
import { StudioPage } from "@/components/studio/studio-page";
import { pageTitle, studioCard } from "@/components/studio/styles";
import { pct } from "./format";

export function PageHeader({ title, subtitle, action, headingRef }: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <h1 className={pageTitle + " focus:outline-none"} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
        {subtitle && <p className="mt-1 text-body-lg text-graphite">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageSkeleton({ title }: { title: string }) {
  return (
    <div role="status" aria-label={`Loading ${title}`}>
      <h1 className={pageTitle}>{title}</h1>
      <div className="mt-2 h-5 w-64 max-w-full animate-pulse rounded-full bg-panel" />
      <div className={studioCard + " mt-6 h-40 animate-pulse"} />
      <div className={studioCard + " mt-6 h-24 animate-pulse"} />
      <div className="mt-8 space-y-3">
        <div className="h-5 w-1/3 animate-pulse rounded bg-rule/60" />
        <div className="h-16 animate-pulse rounded bg-rule/40" />
        <div className="h-16 animate-pulse rounded bg-rule/40" />
      </div>
    </div>
  );
}

export function StudioSkeleton({ title }: { title: string }) {
  return (
    <StudioPage>
      <div role="status" aria-label={`Loading ${title}`} className="flex flex-col gap-6">
        <h1 className={pageTitle}>{title}</h1>
        <div className="h-11 animate-pulse rounded-full bg-panel" />
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-card bg-panel" />
          ))}
        </div>
      </div>
    </StudioPage>
  );
}

export function DiffView({ diff, skills }: { diff: PlanDiff; skills: Record<string, string> }) {
  const [r0, r1] = diff.readiness;
  const delta = Math.round((r1 - r0) * 100);
  const masteryRows = Object.entries(diff.mastery).filter(([, [a, b]]) => a !== b);
  const c = diff.skills;
  const ss = diff.self_study;
  const nothing = diff.unchanged || (!masteryRows.length && !c.added.length && !c.removed.length && !c.moved.length && !ss.added.length && !ss.removed.length && delta === 0);
  if (nothing) {
    return <p className="text-graphite">{diff.reasons.length ? diff.reasons.join(" ") : "No changes to the plan."}</p>;
  }
  return (
    <div className="space-y-4">
      {delta !== 0 && (
        <p className="text-lg">
          Ready for the goal: <span className="font-extrabold">{pct(r0)}</span> to <span className="font-extrabold">{pct(r1)}</span>{" "}
          <span className={delta > 0 ? "font-bold text-good" : "font-bold text-accent-strong"}>
            ({delta > 0 ? `up ${delta}` : `down ${-delta}`} points)
          </span>
        </p>
      )}
      {masteryRows.length > 0 && (
        <div>
          <h4 className="font-bold">Skill levels</h4>
          <ul className="mt-1 space-y-1">
            {masteryRows.map(([k, [a, b]]) => (
              <li key={k} className="flex flex-wrap justify-between gap-x-4">
                <span>{skills[k] ?? k}</span>
                <span className="text-graphite">
                  {pct(a)} to <span className="font-bold text-ink">{pct(b)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(c.added.length > 0 || c.removed.length > 0 || c.moved.length > 0) && (
        <div>
          <h4 className="font-bold">Your path</h4>
          <ul className="mt-1 space-y-1">
            {c.added.map((x) => (
              <li key={`a${x.skill_id}`}>
                <span className="font-bold text-good">Added</span> {x.name}
                {x.reason && <span className="text-graphite">. {x.reason}</span>}
              </li>
            ))}
            {c.removed.map((x) => (
              <li key={`r${x.skill_id}`}>
                <span className="font-bold text-accent-strong">Removed</span> {x.name}
                {x.reason && <span className="text-graphite">. {x.reason}</span>}
              </li>
            ))}
            {c.moved.map((x) => (
              <li key={`m${x.skill_id}`}>
                <span className="font-bold">Moved</span> {x.name} from step {x.from} to step {x.to}
              </li>
            ))}
          </ul>
        </div>
      )}
      {(ss.added.length > 0 || ss.removed.length > 0) && (
        <div>
          <h4 className="font-bold">
            Study left ({Math.round(diff.total_hours[0])} h to {Math.round(diff.total_hours[1])} h)
          </h4>
          <ul className="mt-1 space-y-1">
            {ss.added.map((x) => (
              <li key={`sa${x.item_id}`}>
                <span className="font-bold text-good">Added</span> {x.label}, {x.hours} h
                {x.reason && <span className="block text-[0.9375rem] text-graphite">{x.reason}</span>}
              </li>
            ))}
            {ss.removed.map((x) => (
              <li key={`sr${x.item_id}`}>
                <span className="font-bold text-accent-strong">Removed</span> {x.label}, {x.hours} h
                {x.reason && <span className="block text-[0.9375rem] text-graphite">{x.reason}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
