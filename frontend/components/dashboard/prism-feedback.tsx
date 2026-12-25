"use client";

import { useState } from "react";
import { reviewApi } from "@/lib/api/review";

export function PrismFeedback({ questionId, attemptId }: { questionId: string; attemptId: string }) {
  const [loading, setLoading] = useState(false);
  const [revisit, setRevisit] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setRevisit((await reviewApi.feedback(questionId, attemptId)).revisit);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Extra feedback is unavailable.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-3">
      <button type="button" disabled={loading || revisit !== null} onClick={() => void load()}
        className="min-h-9 rounded-field border border-line px-3 text-sm font-bold hover:border-ink disabled:opacity-50">
        {loading ? "Checking your explanation…" : "Feedback on my explanation"}
      </button>
      {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
      {revisit && (
        <div role="status" className="mt-2 rounded-field bg-chalk p-3 text-sm">
          <p className="font-bold">{revisit.length ? "Points to revisit" : "No clear gaps spotted."}</p>
          {revisit.length > 0 && <ul className="mt-1 list-disc pl-5">{revisit.map((point) => <li key={point}>{point}</li>)}</ul>}
          <p className="mt-1 text-graphite">This suggestion doesn’t change your practice result.</p>
        </div>
      )}
    </div>
  );
}
