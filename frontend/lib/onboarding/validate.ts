import type { Draft } from "./draft";
import type { StepId } from "./steps";

export type Errors = Record<string, string>;

export function validate(step: StepId, d: Draft): Errors {
  if (step === "name" && !d.name.trim()) return { name: "Enter your name." };
  if (step === "goal" && !d.goal_id) return { goal: "Pick a goal, or describe yours in your own words." };
  return {};
}
