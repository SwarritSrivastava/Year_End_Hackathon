"use client";

import { useState } from "react";
import { authApi, ApiError, type AuthResponse } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { EmptyNote, ErrorNote } from "@/components/ui/states";

export function DemoStudents({ onSignedIn }: { onSignedIn: (s: AuthResponse, guidedPractice: boolean) => void }) {
  const personas = useAsync(() => authApi.getDemoPersonas(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(id: string) {
    setBusy(id);
    setError(null);
    try {
      onSignedIn(await authApi.demoLogin(id), id === "demo_software");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't open that demo student. Try again.");
      setBusy(null);
    }
  }

  return (
    <section id="sample-students" aria-labelledby="demo-heading" className="mt-6 scroll-mt-6 border-b border-line pb-8">
      <h2 id="demo-heading" className="text-headline-sm">
        Reviewing Manabi? Start with a sample student
      </h2>
      <p className="mt-1 text-body-sm text-graphite">
        Start a fresh sample session without signing up. Choose Kavya for a guided Python exercise, or open another student’s plan.
      </p>
      <div className="mt-3 space-y-2">
        {personas.loading && <p className="text-graphite">Loading sample students…</p>}
        {personas.error && <ErrorNote message="Couldn't load sample students." onRetry={personas.retry} />}
        {personas.data?.length === 0 && <EmptyNote>No sample students are set up.</EmptyNote>}
        {error && <ErrorNote message={error} />}
        {personas.data?.map((p) => (
          <button
            key={p.persona_id}
            type="button"
            disabled={busy !== null}
            onClick={() => pick(p.persona_id)}
            className="flex w-full items-center justify-between gap-3 rounded-panel border border-line bg-chalk px-4 py-3 text-left hover:bg-panel disabled:opacity-60"
          >
            <span>
              <span className="block text-label-lg">{p.title}</span>
              <span className="text-body-sm text-graphite">{p.subtitle}</span>
            </span>
            <span className="shrink-0 rounded-full bg-sage-container px-3 py-1.5 text-label-sm text-on-sage">
              {busy === p.persona_id ? "Opening…" : p.persona_id === "demo_software" ? "Try it" : "Open"}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
