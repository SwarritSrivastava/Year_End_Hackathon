"use client";

import { useId, useState } from "react";
import { onboardingApi, type Goal } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ErrorNote, Loading } from "@/components/ui/states";
import { StepHeading } from "../onboarding-shell";
import type { StepProps } from "./types";

export function StepGoal({ draft, update }: StepProps) {
  const goals = useAsync(() => onboardingApi.getGoals(), []);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();

  async function understand() {
    const text = draft.goal_text.trim();
    if (text.length < 3 || reading) return;
    setReading(true);
    setNote(null);
    setError(null);
    try {
      const r = await onboardingApi.parseGoal(text);
      const name = goals.data?.find((g) => g.goal_id === r.goal_id)?.name;
      if (r.status === "matched" && r.goal_id) {
        update({ goal_id: r.goal_id });
        setNote(`That sounds like ${name ?? "one of our goals"}. Change it below if it's not right.`);
      } else setNote(r.message ?? "We couldn't match that to a goal. Pick the closest one below.");
    } catch {
      setError("Couldn't read that right now. Pick a goal below instead.");
    } finally {
      setReading(false);
    }
  }

  return (
    <section aria-labelledby="step-heading">
      <StepHeading title="What do you want to become?" intro="Write it in your own words, in any language, or pick a goal below." />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void understand();
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Your goal in your own words
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={inputId}
            value={draft.goal_text}
            maxLength={500}
            placeholder="e.g. I want to build apps at a startup"
            onChange={(e) => update({ goal_text: e.target.value })}
            className="h-12 min-w-0 flex-1 rounded-field border border-rule bg-surface px-4 focus:border-accent focus:outline-2 focus:outline-offset-2 focus:outline-accent"
          />
          <button
            type="submit"
            disabled={reading || draft.goal_text.trim().length < 3}
            className="h-12 rounded-field bg-ink px-5 font-bold text-white hover:bg-graphite disabled:opacity-50"
          >
            {reading ? "Reading…" : "Find my goal"}
          </button>
        </div>
      </form>
      <div className="mt-3 min-h-7 text-[0.9375rem]" aria-live="polite">
        {note && <p>{note}</p>}
        {error && <ErrorNote message={error} />}
      </div>

      {goals.loading && <Loading label="Loading goals…" />}
      {goals.error && <ErrorNote message="Couldn't load the goals." onRetry={goals.retry} />}
      <fieldset className="mt-3">
        <legend className="mb-3 text-lg font-extrabold">Goals</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {goals.data?.map((g) => <GoalCard key={g.goal_id} goal={g} checked={draft.goal_id === g.goal_id} onPick={() => update({ goal_id: g.goal_id })} />)}
        </div>
      </fieldset>
    </section>
  );
}

function GoalCard({ goal, checked, onPick }: { goal: Goal; checked: boolean; onPick: () => void }) {
  return (
    <label
      className={
        "flex cursor-pointer flex-col rounded-panel border bg-surface p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent " +
        (checked ? "border-accent shadow-[inset_0_0_0_1px_var(--color-accent)]" : "border-line hover:border-graphite")
      }
    >
      <span className="flex items-start gap-3">
        <input type="radio" name="goal" aria-label={goal.name} className="mt-1 size-[1.125rem] accent-accent" checked={checked} onChange={onPick} />
        <span>
          <span className="block text-lg leading-snug font-extrabold">{goal.name}</span>
          <span className="text-graphite">{goal.description}</span>
        </span>
      </span>
      <span className="mt-3 block text-[0.9375rem]">
        <span className="font-bold">The work: </span>
        {goal.what_the_work_is}
      </span>
      <span className="mt-2 block text-[0.9375rem]">
        <span className="font-bold">Roles: </span>
        {goal.typical_roles.join(", ")}
      </span>
    </label>
  );
}
