import { TextField } from "@/components/ui/text-field";
import { StepHeading } from "../onboarding-shell";
import type { StepProps } from "./types";

export function StepName({ draft, update, errors }: StepProps) {
  return (
    <section aria-labelledby="step-heading">
      <StepHeading title="What should we call you?" intro="Next you pick a goal, and we work out the skills it needs." />
      <TextField label="Your name" autoComplete="name" value={draft.name} onChange={(e) => update({ name: e.target.value })} error={errors.name} />
    </section>
  );
}
