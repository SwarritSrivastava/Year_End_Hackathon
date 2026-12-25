import type { Draft } from "@/lib/onboarding/draft";
import type { Errors } from "@/lib/onboarding/validate";

export type StepProps = {
  studentId: string;
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  errors: Errors;
  goTo: (i: number) => void;
};
