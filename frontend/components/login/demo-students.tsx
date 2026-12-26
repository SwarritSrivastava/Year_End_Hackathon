"use client";

import { useState } from "react";
import { authApi, ApiError, type AuthResponse } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { EmptyNote, ErrorNote } from "@/components/ui/states";

export function DemoStudents({ onSignedIn }: { onSignedIn: (s: AuthResponse) => void }) {
  const personas = useAsync(() => authApi.getDemoPersonas(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(id: string) {
    setBusy(id);
    setError(null);
    try {
      onSignedIn(await authApi.demoLogin(id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't open that demo student. Try again.");
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="demo-heading" className="mb-10 border-b border-rule pb-8">
      <h2 id="demo-heading" className="font-bold">
        Reviewing Manabi? Start with a sample student
      </h2>
      <p className="mt-1 text-[0.9375rem] text-graphite">
        One click, no sign-up: their plan, tests and progress are ready. Ask Manabi works too — a Sarvam key is only
        needed for live answers on your own server.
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
            className="flex w-full items-center justify-between gap-3 rounded-field border border-rule bg-surface px-4 py-3 text-left hover:border-graphite disabled:opacity-60"
          >
            <span>
              <span className="block font-bold">{p.title}</span>
              <span className="text-[0.9375rem] text-graphite">{p.subtitle}</span>
            </span>
            <span className="shrink-0 text-[0.9375rem] font-bold text-accent">{busy === p.persona_id ? "Opening…" : "Open"}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
