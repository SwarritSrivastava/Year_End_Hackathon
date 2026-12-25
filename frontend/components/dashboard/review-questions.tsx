"use client";

import { useEffect, useState } from "react";
import { reviewApi, type ReviewQuestion } from "@/lib/api/review";

export function ReviewQuestions({ kind, id, enabled }: { kind: "lesson" | "note"; id: string; enabled?: boolean }) {
  const [available, setAvailable] = useState(false);
  const [questions, setQuestions] = useState<ReviewQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (enabled !== undefined) return;
    let active = true;
    void reviewApi.available().then(({ enabled }) => {
      if (active) setAvailable(enabled);
    }, () => {});
    return () => { active = false; };
  }, [enabled]);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      setQuestions((await reviewApi.generate(kind, id)).questions);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Review questions could not be generated.");
    } finally {
      setLoading(false);
    }
  }

  if (!(enabled ?? available)) return null;
  return (
    <div className="mt-2 text-sm">
      <button type="button" disabled={loading || questions.length > 0} onClick={() => void generate()}
        className="min-h-8 rounded-field border border-line px-2.5 font-bold hover:border-ink disabled:opacity-50">
        {loading ? "Writing questions…" : "Generate 3 review questions"}
      </button>
      {error && <p role="alert" className="mt-1 text-danger">{error}</p>}
      {questions.length > 0 && (
        <div className="mt-2">
          <p className="text-graphite">Generated for self-study. These don’t count toward mastery.</p>
          <ol className="mt-2 list-decimal space-y-2 pl-5">
            {questions.map(({ question, answer }) => (
              <li key={question}>
                <p dir="auto" className="font-bold">{question}</p>
                <details className="mt-1">
                  <summary className="cursor-pointer text-accent">Show answer</summary>
                  <p dir="auto" className="mt-1">{answer}</p>
                </details>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
