export const STEPS = [
  { id: "name", label: "Your name" },
  { id: "goal", label: "Your goal" },
  { id: "skills", label: "What you know", optional: true },
  { id: "time", label: "Your time" },
  { id: "review", label: "Review" },
] as const;

export type StepId = (typeof STEPS)[number]["id"];
