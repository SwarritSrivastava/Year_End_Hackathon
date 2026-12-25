"use client";

import { useEffect, useState } from "react";
import { post, request } from "@/lib/api/http";

type Draft = { summary: string; next_steps: string[] };
const path = "/me/plan/weekly-review";

export function WeeklyReview() {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void request<{ enabled: boolean }>(path).then((configuration) => {
      if (active) setEnabled(configuration.enabled);
    }, () => {});
    return () => { active = false; };
  }, []);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      setDraft(await post<Draft>(path));
    } catch (error) {
      setError(error instanceof Error ? error.message : "The weekly review could not be drafted.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) return null;
  return (
    <section className="rounded-panel border border-line bg-surface p-4">
      <h2 className="font-extrabold">Weekly review</h2>
      <p className="mt-1 text-sm text-graphite">Get three suggestions based on your plan and the last seven days of practice.</p>
      <button type="button" disabled={busy} onClick={() => void generate()}
        className="mt-2 min-h-9 rounded-field border border-rule px-3 text-sm font-bold hover:border-ink disabled:opacity-50">
        {busy ? "Drafting…" : "Draft my weekly review"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {draft && <div aria-live="polite" className="mt-3 rounded-field bg-chalk p-3 text-sm">
        <p>{draft.summary}</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          {draft.next_steps.map((step, index) => <li key={index}>{step}</li>)}
        </ol>
        <p className="mt-2 text-graphite">Draft only. Your plan has not changed.</p>
      </div>}
    </section>
  );
}
