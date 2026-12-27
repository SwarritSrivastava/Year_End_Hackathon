"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { codeExercisesApi, type CodeProgress } from "@/lib/api/code-exercises";
import { completedCapstoneStages, expenseTracker } from "@/lib/content/capstone";
import { CODE_EXERCISES } from "@/lib/content/code-exercises";
import { useAsync } from "@/lib/use-async";
import { pillOutline, studioCard } from "@/components/studio/styles";
import { ErrorNote } from "@/components/ui/states";
import { useDashboard } from "./context";
import { TryCode } from "./try-code";

const stages = CODE_EXERCISES.filter((exercise) => expenseTracker.stages.includes(exercise.id));

export function CapstoneCard() {
  const { studentId, data } = useDashboard();
  if (data.overview.goal_id !== expenseTracker.goalId) return null;
  return <ExpenseTracker key={studentId} studentId={studentId} />;
}

function ExpenseTracker({ studentId }: { studentId: string }) {
  const saved = useAsync(() => codeExercisesApi.list(studentId), [studentId]);
  const [passedHere, setPassedHere] = useState<string[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [code, setCode] = useState(stages[0].starter);
  const [savedInBrowser, setSavedInBrowser] = useState(true);
  const draftKey = `manabi:expense-tracker:${studentId}`;

  useEffect(() => {
    try {
      setCode(localStorage.getItem(draftKey) ?? stages[0].starter);
    } catch {
      setSavedInBrowser(false);
    }
  }, [draftKey]);

  const markPassed = useCallback((progress: CodeProgress) => {
    setPassedHere((ids) => [...new Set([...ids, progress.exercise_id])]);
  }, []);

  function updateDraft(value: string) {
    setCode(value);
    try {
      localStorage.setItem(draftKey, value);
    } catch {
      setSavedInBrowser(false);
    }
  }

  const passed = [...(saved.data?.progress.map(({ exercise_id }) => exercise_id) ?? []), ...passedHere];
  const completed = completedCapstoneStages(passed);
  const selected = picked ?? Math.min(completed, stages.length - 1);
  const exercise = stages[selected];
  const last = selected === stages.length - 1;

  return (
    <section className={studioCard + " p-5 sm:p-6"} aria-labelledby="capstone-heading">
      <p className="text-label text-graphite">Practice project · {completed} of {stages.length} stages complete</p>
      <h2 id="capstone-heading" className="mt-1 text-headline-sm">{expenseTracker.title}</h2>
      <p className="mt-1 text-body-sm text-graphite">Build one Python program in four stages and download it when you’re done. The checks save your practice progress separately from mastery.</p>
      {saved.error && <ErrorNote message={saved.error} onRetry={saved.retry} />}
      <ol className="mt-4 flex flex-wrap gap-2" aria-label="Project stages">
        {stages.map((stage, index) => (
          <li key={stage.id}>
            <button
              type="button"
              className={pillOutline + " disabled:cursor-default disabled:opacity-55 aria-pressed:bg-sage-container"}
              aria-pressed={index === selected}
              disabled={index > completed || saved.loading}
              onClick={() => setPicked(index)}
            >
              {index + 1}. {stage.title}{index < completed ? " ✓" : ""}
            </button>
          </li>
        ))}
      </ol>
      {saved.loading && <p role="status" className="mt-3 text-body-sm">Loading project progress…</p>}
      {!saved.loading && (
        <div className="mt-4 space-y-3">
          <p className="text-body-sm text-graphite">
            {savedInBrowser ? "Your draft stays in this browser." : "This browser couldn’t save the draft. Download a copy before leaving."}{" "}
            <Link href={`/dashboard/lesson?topic=${encodeURIComponent(exercise.topic_id)}`} className="font-bold underline">Read the related lesson</Link>
          </p>
          <TryCode
            key={exercise.id}
            exercise={exercise}
            draft={{ code, onChange: updateDraft }}
            onSaved={(progress) => {
              setPicked((current) => current ?? selected);
              markPassed(progress);
            }}
            download={{ filename: expenseTracker.filename, appendix: last ? expenseTracker.demo : "" }}
          />
        </div>
      )}
    </section>
  );
}
