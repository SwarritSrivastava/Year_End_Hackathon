"use client";

import { onboardingApi } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { ErrorNote, Loading } from "@/components/ui/states";
import { StepHeading } from "../onboarding-shell";
import { NeedsStep } from "./needs-step";
import type { StepProps } from "./types";

const LEVELS = [
  { value: "0.1", label: "Haven't used it" },
  { value: "0.35", label: "Know the basics" },
  { value: "0.6", label: "Comfortable" },
  { value: "0.85", label: "Strong" },
];

export function StepSkills({ draft, update, goTo }: StepProps) {
  const goals = useAsync(() => onboardingApi.getGoals(), []);
  const goal = goals.data?.find((g) => g.goal_id === draft.goal_id);

  return (
    <section aria-labelledby="step-heading">
      <StepHeading
        title="What do you already know?"
        intro="These are the skills your goal needs. Rate yourself honestly: this is only a first guess, and a short test replaces it."
      />
      {!draft.goal_id && <NeedsStep step="goal" goTo={goTo} message="Pick a goal first, and we'll show the skills it needs." />}
      {draft.goal_id && goals.loading && <Loading label="Loading skills…" />}
      {goals.error && <ErrorNote message="Couldn't load the skills." onRetry={goals.retry} />}
      <div className="space-y-6">
        {goal?.skills.map((s) => (
          <ChoiceGroup
            key={s.skill_id}
            name={`rate-${s.skill_id}`}
            legend={s.name}
            hint={`Your goal needs about ${Math.round(s.required_level * 100)}%.`}
            options={LEVELS}
            value={draft.ratings[s.skill_id] === undefined ? null : String(draft.ratings[s.skill_id])}
            onChange={(v) => update({ ratings: { ...draft.ratings, [s.skill_id]: Number(v) } })}
          />
        ))}
      </div>
    </section>
  );
}
