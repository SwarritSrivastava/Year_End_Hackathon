"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api/http";
import { clearSession, getSession } from "@/lib/session";
import { loadDraft, newDraft, saveDraft, type Draft } from "@/lib/onboarding/draft";
import { STEPS } from "@/lib/onboarding/steps";
import { validate, type Errors } from "@/lib/onboarding/validate";
import { Loading } from "@/components/ui/states";
import { OnboardingShell, StepActions, type SaveState } from "./onboarding-shell";
import { StepName } from "./steps/step-name";
import { StepGoal } from "./steps/step-goal";
import { StepSkills } from "./steps/step-skills";
import { StepTime } from "./steps/step-time";
import { StepReview } from "./steps/step-review";
import type { StepProps } from "./steps/types";

const COMPONENTS: Record<(typeof STEPS)[number]["id"], (p: StepProps) => React.ReactNode> = {
  name: StepName,
  goal: StepGoal,
  skills: StepSkills,
  time: StepTime,
  review: StepReview,
};

export function OnboardingFlow() {
  const router = useRouter();
  const [studentId, setStudentId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [attempted, setAttempted] = useState(false);
  const headingFocus = useRef(false);
  const dirty = useRef(false);

  useEffect(() => {
    if (!draft || !studentId || !dirty.current) return;
    setSaveState(saveDraft(studentId, draft) ? "saved" : "unavailable");
  }, [draft, studentId]);

  useEffect(() => {
    const session = getSession();
    if (!session) {
      router.replace("/login");
      return;
    }
    setStudentId(session.student_id);
    setDraft(loadDraft(session.student_id) ?? newDraft(session.name));
  }, [router]);

  useEffect(() => {
    if (!headingFocus.current) return;
    headingFocus.current = false;
    window.scrollTo({ top: 0 });
    document.getElementById("step-heading")?.focus();
  }, [draft?.step]);

  if (!draft || !studentId) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-24">
        <Loading label="Opening your setup…" />
      </div>
    );
  }

  function update(patch: Partial<Draft>) {
    dirty.current = true;
    setDraft((prev) => ({ ...prev!, ...patch }));
  }

  function goTo(i: number) {
    headingFocus.current = true;
    setAttempted(false);
    update({ step: i, furthest: Math.max(draft!.furthest, i) });
  }

  const step = STEPS[draft.step];
  const Step = COMPONENTS[step.id];

  const errors: Errors = attempted ? validate(step.id, draft) : {};

  function next() {
    setAttempted(true);
    if (Object.keys(validate(step.id, draft!)).length) return;
    goTo(Math.min(draft!.step + 1, STEPS.length - 1));
  }

  const errorCount = Object.keys(errors).length;

  return (
    <OnboardingShell
      step={draft.step}
      complete={STEPS.map((st, i) => i <= draft.furthest && Object.keys(validate(st.id, draft)).length === 0)}
      onJump={goTo}
      saveState={saveState}
      onSignOut={async () => {
        await post("/auth/logout").catch(() => undefined);
        clearSession();
        router.replace("/login");
      }}
    >
      <Step studentId={studentId} draft={draft} update={update} errors={errors} goTo={goTo} />
      {step.id !== "review" && (
        <StepActions
          onBack={draft.step > 0 ? () => goTo(draft.step - 1) : undefined}
          onSkip={"optional" in step && step.optional ? () => goTo(draft.step + 1) : undefined}
          onNext={next}
          error={errorCount ? (errors.goal ?? "Fix the highlighted fields to continue.") : null}
        />
      )}
    </OnboardingShell>
  );
}
