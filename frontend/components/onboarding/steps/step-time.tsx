"use client";

import { useId } from "react";
import { StepHeading } from "../onboarding-shell";
import type { StepProps } from "./types";

export function StepTime({ draft, update }: StepProps) {
  const id = useId();
  const hours = draft.hours_per_week;
  return (
    <section aria-labelledby="step-heading">
      <StepHeading title="How much time do you have?" intro="Be realistic about a normal week. You can change this any time." />
      <label htmlFor={id} className="block font-bold">
        Study hours per week
      </label>
      <p className="mt-1 text-[2rem] leading-tight font-extrabold tabular-nums">
        {hours} <span className="text-lg font-bold text-graphite">hours a week</span>
      </p>
      <input
        id={id}
        type="range"
        min={2}
        max={30}
        step={1}
        value={hours}
        onChange={(e) => update({ hours_per_week: Number(e.target.value) })}
        aria-valuetext={`${hours} hours a week`}
        className="mt-2 w-full accent-accent"
      />
      <div className="flex justify-between text-[0.875rem] text-graphite" aria-hidden>
        <span>2</span>
        <span>About an hour a day is 7</span>
        <span>30</span>
      </div>
    </section>
  );
}
