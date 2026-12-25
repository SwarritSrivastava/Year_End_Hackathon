import { STEPS, type StepId } from "@/lib/onboarding/steps";

export function NeedsStep({ step, message, goTo }: { step: StepId; message: string; goTo: (i: number) => void }) {
  const i = STEPS.findIndex((s) => s.id === step);
  return (
    <div className="rounded-panel border border-dashed border-graphite/40 bg-surface px-5 py-6">
      <p>{message}</p>
      <button
        type="button"
        onClick={() => goTo(i)}
        className="mt-3 h-11 rounded-field bg-ink px-5 font-bold text-white hover:bg-graphite"
      >
        Go to {STEPS[i].label}
      </button>
    </div>
  );
}
