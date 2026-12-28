"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GoogleAccount } from "@/components/auth/google-account";
import { GitHubAccount } from "@/components/auth/github-account";
import { pillDark, pillOutline, studioCard } from "@/components/studio/styles";
import { ApiError, dashboardApi, onboardingApi, type PlanDiff, type PlanVersion } from "@/lib/api";
import { post } from "@/lib/api/http";
import { clearSession } from "@/lib/session";
import { useAsync } from "@/lib/use-async";
import { ErrorNote, Loading } from "@/components/ui/states";
import { useDashboard, useScreenContext } from "./context";
import { pct } from "./format";
import { DiffView, PageHeader } from "./page-bits";

type Save = { state: "idle" } | { state: "saving" } | { state: "done"; diff: PlanDiff | null } | { state: "error"; message: string };

function useReplan() {
  const { setPlan } = useDashboard();
  const [save, setSave] = useState<Save>({ state: "idle" });
  const run = async (change: () => Promise<PlanVersion>) => {
    setSave({ state: "saving" });
    try {
      const v = await change();
      setPlan(v);
      setSave({ state: "done", diff: v.diff });
      return true;
    } catch (e) {
      setSave({ state: "error", message: e instanceof ApiError ? e.message : "That wasn't saved. Try again." });
      return false;
    }
  };
  return { save, run };
}

function SaveResult({ save }: { save: Save }) {
  const { data } = useDashboard();
  return (
    <div className="mt-4" aria-live="polite">
      {save.state === "error" && <ErrorNote message={save.message} />}
      {save.state === "done" && (
        <div className="space-y-2">
          <p className="font-bold">Plan updated</p>
          {save.diff && <DiffView diff={save.diff} skills={data.skills} />}
        </div>
      )}
    </div>
  );
}

export function GoalScreen() {
  const router = useRouter();
  const { studentId, data } = useDashboard();
  const o = data.overview;
  const [hours, setHours] = useState(o.hours_per_week);
  const time = useReplan();

  useScreenContext({
    screen: "Goal",
    facts: [
      `goal: ${o.goal_name}${o.goal_text ? ` (in the student's words: "${o.goal_text}")` : ""}`,
      `skills the goal needs: ${data.goal_requirements.map((g) => `${g.name} ${pct(g.required_level)}`).join(", ")}`,
      `hours per week: ${o.hours_per_week}`,
    ].join("\n"),
    suggestions: ["Is my goal realistic in the time I have?", "What changes if I study 2 more hours a week?", "Which goal fits my skills best?"],
  });

  async function signOut() {
    await post("/auth/logout").catch(() => undefined);
    clearSession();
    router.replace("/login");
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Goal" subtitle="What you're working towards, and the time you have for it" />

      <section aria-labelledby="goal-h" className={studioCard + " overflow-hidden"}>
        <div className="bg-sage-container p-5 sm:p-6">
          <h2 id="goal-h" className="text-label text-on-sage">
            Your goal
          </h2>
          <p className="mt-1 text-headline">{o.goal_name}</p>
          {o.goal_text && <p className="mt-2 text-graphite italic">&ldquo;{o.goal_text}&rdquo;</p>}
        </div>
        <div className="p-5 sm:p-6">
          <h3 className="text-headline-sm">What this goal needs</h3>
          <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {data.goal_requirements.map((g) => (
              <li key={g.skill_id} className="flex justify-between gap-3 border-b border-line py-2">
                <span>{g.name}</span>
                <span className="shrink-0 text-graphite">needs {pct(g.required_level)}</span>
              </li>
            ))}
          </ul>
          <ChangeGoal />
        </div>
      </section>

      <section aria-labelledby="time-h" className={studioCard + " p-5 sm:p-6"}>
        <h2 id="time-h" className="text-headline">
          Study time
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <label htmlFor="hours" className="sr-only">
            Hours per week
          </label>
          <input
            id="hours"
            type="range"
            min={2}
            max={30}
            step={1}
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            className="w-full max-w-sm accent-[var(--color-accent)]"
          />
          <p className="w-28 text-lg">
            <span className="font-extrabold">{hours}</span> h a week
          </p>
          <button
            type="button"
            disabled={hours === o.hours_per_week || time.save.state === "saving"}
            onClick={() => void time.run(() => dashboardApi.updateHours(studentId, hours))}
            className={pillDark}
          >
            {time.save.state === "saving" ? "Updating…" : "Save"}
          </button>
        </div>
        <SaveResult save={time.save} />
      </section>

      <Link href="/dashboard/integrations" className={studioCard + " flex flex-wrap items-center justify-between gap-2 p-5 hover:border-rule sm:p-6"}>
        <span>
          <span className="block text-headline-sm">Sarvam integrations</span>
          <span className="mt-1 block text-body-sm text-graphite">Which voice, translation and model features are switched on.</span>
        </span>
        <span aria-hidden className="font-bold text-accent">View</span>
      </Link>

      <GoogleAccount key={`google-${studentId}`} />
      <GitHubAccount key={`github-${studentId}`} />
      <button type="button" onClick={() => void signOut()} className={pillOutline}>
        Sign out
      </button>
    </div>
  );
}

function ChangeGoal() {
  const { studentId, data } = useDashboard();
  const current = data.overview.goal_id;
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(current);
  const goals = useAsync(() => onboardingApi.getGoals(), []);
  const { save, run } = useReplan();

  return (
    <div className="mt-5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={pillOutline}
      >
        {open ? "Keep this goal" : "Change goal"}
      </button>
      {open && (
        <div className="mt-4">
          {goals.loading && <Loading label="Loading goals…" />}
          {goals.error && <ErrorNote message={goals.error} onRetry={goals.retry} />}
          <fieldset>
            <legend className="sr-only">Pick a goal</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {goals.data?.map((g) => (
                <label
                  key={g.goal_id}
                  className={"flex cursor-pointer gap-3 rounded-field border p-3 " + (picked === g.goal_id ? "border-accent bg-accent-wash" : "border-line hover:border-graphite")}
                >
                  <input type="radio" name="new-goal" className="mt-1 size-4 accent-accent" checked={picked === g.goal_id} onChange={() => setPicked(g.goal_id)} />
                  <span>
                    <span className="block font-bold">{g.name}</span>
                    <span className="text-[0.9375rem] text-graphite">{g.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <button
            type="button"
            disabled={picked === current || save.state === "saving"}
            onClick={() => void run(() => dashboardApi.updateGoal(studentId, picked)).then((ok) => ok && setOpen(false))}
            className={pillDark + " mt-3"}
          >
            {save.state === "saving" ? "Updating…" : "Switch to this goal"}
          </button>
        </div>
      )}
      <SaveResult save={save} />
    </div>
  );
}
