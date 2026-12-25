"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { onboardingApi } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { STEPS, type StepId } from "@/lib/onboarding/steps";
import { validate } from "@/lib/onboarding/validate";
import { ErrorNote } from "@/components/ui/states";
import { StepActions, StepHeading } from "../onboarding-shell";
import type { StepProps } from "./types";

const indexOf = (id: StepId) => STEPS.findIndex((s) => s.id === id);

export function StepReview({ draft, update, goTo }: StepProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const goals = useAsync(() => onboardingApi.getGoals(), []);
  const goal = goals.data?.find((g) => g.goal_id === draft.goal_id);
  const ratings = Object.fromEntries(Object.entries(draft.ratings).filter(([id]) => goal?.skills.some((s) => s.skill_id === id)));
  const rated = Object.keys(ratings).length;
  const missing = STEPS.filter((s) => Object.keys(validate(s.id, draft)).length > 0);

  async function submit() {
    if (missing.length || !draft.goal_id) {
      setError(`Finish ${missing.map((m) => m.label.toLowerCase()).join(" and ")} before saving.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onboardingApi.submitProfile({
        name: draft.name.trim(),
        goal_id: draft.goal_id,
        goal_text: draft.goal_text.trim(),
        hours_per_week: draft.hours_per_week,
        self_declared_skills: goal ? ratings : draft.ratings,
      });
      update({ submitted_at: new Date().toISOString() });
    } catch (e) {
      setError(`${e instanceof Error ? e.message : "Couldn't save your answers."} They are still saved here; try again.`);
    } finally {
      setSaving(false);
    }
  }

  if (draft.submitted_at) return <Done name={draft.name} onEdit={() => update({ submitted_at: null })} />;

  return (
    <section aria-labelledby="step-heading">
      <StepHeading title="Check everything once" intro="This is what we build your skill path from." />
      <dl className="divide-y divide-rule rounded-panel border border-rule bg-surface">
        <Row label="Name" onEdit={() => goTo(indexOf("name"))}>
          {draft.name || "Not set"}
        </Row>
        <Row label="Goal" onEdit={() => goTo(indexOf("goal"))}>
          {goal?.name ?? "Not set"}
        </Row>
        <Row label="Skills" onEdit={() => goTo(indexOf("skills"))}>
          {goal ? `${goal.skills.length} needed, ${rated} rated by you` : "Pick a goal first"}
        </Row>
        <Row label="Time" onEdit={() => goTo(indexOf("time"))}>
          {draft.hours_per_week} hours a week
        </Row>
      </dl>
      {error && (
        <div className="mt-6">
          <ErrorNote message={error} />
        </div>
      )}
      <StepActions onBack={() => goTo(indexOf("time"))} onNext={submit} busy={saving} nextLabel={saving ? "Saving…" : "Build my path"} />
    </section>
  );
}

function Row({ label, onEdit, children }: { label: string; onEdit: () => void; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1 px-4 py-4 sm:grid-cols-[8rem_1fr_auto] sm:px-5">
      <dt className="font-bold">{label}</dt>
      <dd>{children}</dd>
      <dd>
        <button type="button" onClick={onEdit} className="font-bold text-accent underline underline-offset-4 hover:text-accent-strong">
          Edit<span className="sr-only"> {label.toLowerCase()}</span>
        </button>
      </dd>
    </div>
  );
}

function Done({ name, onEdit }: { name: string; onEdit: () => void }) {
  return (
    <section aria-labelledby="step-heading">
      <StepHeading title={`You're set up, ${name.split(" ")[0] || "there"}`} intro="Your skill path is ready." />
      <div className="rounded-panel border-2 border-ink bg-surface p-5 sm:p-6">
        <p className="text-[1.375rem] leading-snug font-extrabold">One last thing: a 15-minute test</p>
        <p className="mt-2 text-graphite">
          Questions get easier or harder based on your answers, so your path starts at your real level instead of a guess. You can pause and come back.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/diagnostic" className="inline-flex h-12 items-center rounded-field bg-accent px-6 font-bold text-white hover:bg-accent-strong">
            Start the test
          </Link>
          <Link href="/dashboard/today" className="font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
            Do it later
          </Link>
        </div>
      </div>
      <button type="button" onClick={onEdit} className="mt-5 font-bold text-graphite underline underline-offset-4 hover:text-ink">
        Change my answers
      </button>
    </section>
  );
}
