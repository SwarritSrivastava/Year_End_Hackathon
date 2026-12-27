"use client";

import { dashboardApi } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ErrorNote } from "@/components/ui/states";
import { chip, studioCard } from "@/components/studio/styles";
import { useScreenContext } from "./context";
import { PageHeader, PageSkeleton } from "./page-bits";

export function IntegrationsScreen() {
  const data = useAsync(() => dashboardApi.getIntegrations(), []);

  useScreenContext(
    data.data
      ? {
          screen: "the integrations page",
          facts: `${data.data.ready} of ${data.data.total} Sarvam integrations are ready.\n` +
            data.data.items.map((i) => `${i.name}: ${i.status === "ready" ? "ready" : "needs setup"}`).join("\n"),
          suggestions: ["Which Sarvam features are switched off, and how do I turn them on?"],
        }
      : null,
  );

  if (data.error) return <ErrorNote message={data.error} onRetry={data.retry} />;
  if (!data.data) return <PageSkeleton title="Integrations" />;

  return (
    <div>
      <PageHeader
        title="Integrations"
        subtitle={`${data.data.ready} of ${data.data.total} Sarvam integrations are ready on this server. Core tutoring needs only an API key; the rest are optional extras.`}
      />
      <ul className={studioCard + " mt-6 divide-y divide-line px-5 sm:px-6"}>
        {data.data.items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
            <div className="min-w-0 max-w-xl">
              <p className="text-headline-sm">{i.name}</p>
              <p className="text-[0.9375rem] text-graphite">{i.purpose}</p>
              <p className="mt-1 text-[0.9375rem]">
                <span className="font-bold">Try it:</span> {i.where}
              </p>
              {i.status === "setup" && i.hint && (
                <details className="mt-1 text-[0.9375rem] text-graphite">
                  <summary className="cursor-pointer">Not switched on here yet. Setup steps for the site owner</summary>
                  <p className="mt-1 break-words">{i.hint}</p>
                </details>
              )}
            </div>
            <span
              className={chip + (i.status === "ready" ? " border border-good/25" : " border border-line")}
            >
              <span aria-hidden className={"size-2 rounded-full " + (i.status === "ready" ? "bg-good" : "bg-warning")} />
              {i.status === "ready" ? "Ready" : "Needs setup"}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[0.9375rem] text-graphite">
        Running Manabi yourself? <code>node scripts/doctor.mjs</code> checks the same settings from the terminal, and{" "}
        <code>agents/</code> holds the two agent definitions.
      </p>
    </div>
  );
}
