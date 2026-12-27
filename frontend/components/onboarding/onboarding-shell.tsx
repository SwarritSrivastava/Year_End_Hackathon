import { useRef, type ReactNode } from "react";
import { StudioHeader } from "@/components/studio/header";
import { pageTitle, pillDark, pillOutline, pillQuiet } from "@/components/studio/styles";
import { STEPS } from "@/lib/onboarding/steps";

export type SaveState = "idle" | "saved" | "unavailable";

export function OnboardingShell({
  step,
  complete,
  onJump,
  saveState,
  onSignOut,
  children,
}: {
  step: number;
  complete: boolean[];
  onJump: (i: number) => void;
  saveState: SaveState;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const current = STEPS[step];
  const menuRef = useRef<HTMLDetailsElement>(null);
  return (
    <div className="min-h-dvh">
      <StudioHeader>
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
          <span role="status" className="text-body-sm text-graphite empty:hidden">
            {saveState === "saved" && "Progress saved on this device"}
            {saveState === "unavailable" && "Can't save on this device; finish in one go"}
          </span>
          <button type="button" onClick={onSignOut} className={pillOutline}>Sign out</button>
        </div>
      </StudioHeader>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 pt-6 pb-28 sm:px-8 lg:grid-cols-[15rem_1fr] lg:gap-14 lg:pt-12">
        <div className="lg:hidden">
          <details ref={menuRef} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-field py-1 [&::-webkit-details-marker]:hidden">
              <span className="text-body-sm text-graphite">
                Step {step + 1} of {STEPS.length}: <span className="font-bold text-ink">{current.label}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-label text-ink">
                All steps
                <svg aria-hidden viewBox="0 0 24 24" className="size-4 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </summary>
            <div className="mt-3 rounded-card bg-panel p-2">
              <StepList
                step={step}
                complete={complete}
                onJump={(i) => {
                  if (menuRef.current) menuRef.current.open = false;
                  onJump(i);
                }}
              />
            </div>
          </details>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-rule"
            role="progressbar"
            aria-label="Onboarding progress"
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
            aria-valuenow={step + 1}
          >
            <div className="h-full bg-accent transition-[width]" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </div>
        </div>

        <nav aria-label="Onboarding steps" className="hidden self-start rounded-card bg-panel p-4 lg:block">
          <p className="mb-4 text-headline-sm">Set up your path</p>
          <StepList step={step} complete={complete} onJump={onJump} />
          <p className="mt-6 text-[0.9375rem] text-graphite">About 2 minutes. You can leave and come back; we keep your answers.</p>
        </nav>

        <main className="w-full min-w-0 max-w-[44rem] lg:min-h-[70vh]">{children}</main>
      </div>
    </div>
  );
}

function StepList({ step, complete, onJump }: { step: number; complete: boolean[]; onJump: (i: number) => void }) {
  return (
    <ol className="space-y-1">
      {STEPS.map((s, i) => {
        const isCurrent = i === step;
        const done = complete[i] && !isCurrent;
        return (
          <li key={s.id}>
            <button
              type="button"
              aria-current={isCurrent ? "step" : undefined}
              onClick={() => onJump(i)}
              className={
                "flex w-full items-center gap-3 rounded-field px-2.5 py-2 text-left transition-colors " +
                (isCurrent ? "bg-surface text-ink" : "text-graphite hover:bg-surface hover:text-ink")
              }
            >
              <span
                aria-hidden
                className={
                  "grid size-6 shrink-0 place-items-center rounded-full border text-[0.8125rem] font-bold " +
                  (isCurrent
                    ? "border-accent bg-accent text-white"
                    : done
                      ? "border-good/20 bg-good-wash text-good"
                      : "border-rule bg-surface text-graphite")
                }
              >
                {done && !isCurrent ? "✓" : i + 1}
              </span>
              <span>
                {s.label}
                {"optional" in s && s.optional && <span className="font-normal text-graphite"> (optional)</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function StepActions({
  onBack,
  onSkip,
  onNext,
  nextLabel = "Continue",
  busy,
  error,
}: {
  onBack?: () => void;
  onSkip?: () => void;
  onNext: () => void;
  nextLabel?: string;
  busy?: boolean;
  error?: string | null;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:static lg:mt-10 lg:border-0 lg:bg-transparent lg:pb-0">
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-8 lg:px-0 lg:py-0">
        {error && (
          <p role="alert" className="mb-2 text-[0.9375rem] text-danger">
            {error}
          </p>
        )}
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className={pillOutline}
            >
              Back
            </button>
          )}
          <div className="ml-auto flex items-center gap-3">
            {onSkip && (
              <button type="button" onClick={onSkip} className={pillQuiet}>
                Skip
              </button>
            )}
            <button
              type="button"
              onClick={onNext}
              disabled={busy}
              className={pillDark}
            >
              {nextLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StepHeading({ title, intro }: { title: string; intro?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 id="step-heading" tabIndex={-1} className={pageTitle + " focus:outline-none"}>
        {title}
      </h1>
      {intro && <p className="mt-2 max-w-[38rem] text-graphite">{intro}</p>}
    </div>
  );
}
