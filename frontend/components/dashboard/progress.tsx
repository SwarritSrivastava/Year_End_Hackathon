"use client";

import { useState } from "react";
import { pillDark, studioCard } from "@/components/studio/styles";
import { ReadinessRing } from "./readiness-ring";
import Link from "next/link";
import { dashboardApi, type Progress, type SkillMastery } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ErrorNote } from "@/components/ui/states";
import { useDashboard, useScreenContext } from "./context";
import { PageHeader, PageSkeleton } from "./page-bits";
import { pct, shortDate, parseDay, triggerLabel } from "./format";
import * as M from "@/lib/mastery/client";
import type { CheckDecision } from "@/lib/mastery/types";
import { MasteryDecisionCard } from "@/components/mastery/skill-card";
import { masteryEvidenceLines } from "@/lib/content/share-evidence";
import { codeExercisesApi } from "@/lib/api/code-exercises";
import { completedCapstoneStages, expenseTracker } from "@/lib/content/capstone";

const STATUS: Record<string, string> = {
  demonstrated: "At goal level",
  met: "At goal level",
  likely_met_low_evidence: "Probably there",
  developing: "Getting there",
  weak: "Needs work",
  claimed_unverified: "Self-rated, not tested",
  transferred_unconfirmed: "Estimated, not tested",
  unknown: "Not checked yet",
  not_assessed: "Not checked yet",
};

const UNCONFIRMED = new Set(["likely_met_low_evidence", "claimed_unverified", "transferred_unconfirmed", "not_assessed", "unknown"]);

const STRENGTH: Record<string, string> = { strong: "Strong evidence", medium: "Some evidence", weak: "Little evidence" };

const humanize = (v: string) => {
  const t = v.replace(/[_-]+/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
};
const statusLabel = (status: string) => STATUS[status] ?? humanize(status);

const SOURCE: Record<string, string> = {
  diagnostic: "Diagnostic test",
  exercise: "Practice",
  quiz: "Quiz",
  coding: "Coding task",
  project_checkpoint: "Project checkpoint",
  mock_test: "Mock test",
  scheduled_test: "Topic test",
  mastery_check: "Mastery check",
};

export function ProgressScreen() {
  const { studentId, data } = useDashboard();
  const p = useAsync(() => dashboardApi.getProgress(studentId), [studentId, data.plan.version]);

  useScreenContext(
    p.data
      ? {
          screen: "the Progress screen",
          facts: [
            `goal readiness ${pct(p.data.readiness)}`,
            ...p.data.skills.map((s) => `${s.name}: ${pct(s.mastery)} of ${pct(s.required_level)} needed, ${statusLabel(s.status)}, ${(STRENGTH[s.evidence_strength] ?? "evidence").toLowerCase()} from ${s.evidence_source}`),
          ].join("\n"),
          suggestions: [`How do I raise ${p.data.skills[0]?.name ?? "my weakest skill"}?`, "Which skill should I practise this week?", "Why is my readiness not higher?"],
        }
      : null,
  );

  if (p.error) return <ErrorNote message={p.error} onRetry={p.retry} />;
  if (!p.data) return <PageSkeleton title="Progress" />;
  return <ProgressView p={p.data} />;
}

function ProgressView({ p }: { p: Progress }) {
  const { studentId, data } = useDashboard();
  const mastery = useAsync(() => M.summaries(studentId), [studentId, data.plan.version]);
  const checks = mastery.data?.goal_id === data.overview.goal_id ? mastery.data : null;
  const met = p.skills.filter((s) => s.mastery >= s.required_level && !UNCONFIRMED.has(s.status)).length;
  const untested = p.skills.filter((s) => UNCONFIRMED.has(s.status)).length;
  const learning = p.skills.length - met - untested;
  const first = p.readiness_history[0]?.readiness;
  const delta = first !== undefined ? Math.round((p.readiness - first) * 100) : 0;
  return (
    <div className="space-y-6">
      <PageHeader title="Progress" subtitle="Based on your test results" />

      <section aria-labelledby="ready-h" className="grid gap-6 rounded-card bg-sage-container p-5 sm:p-6 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
        <div className="flex items-center gap-5">
          <ReadinessRing value={p.readiness} size={84} strokeWidth={8} />
          <div>
            <h2 id="ready-h" className="text-label text-on-sage">
              Ready for your goal
            </h2>
            <p className="text-display-sm tabular-nums">{pct(p.readiness)}</p>
            {delta !== 0 && <p className="text-[0.875rem] text-graphite">{delta > 0 ? `+${delta}` : delta} points since your first plan</p>}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 lg:border-l lg:border-on-sage/20 lg:pl-6">
          {[
            [met, "at goal level", "bg-good"],
            [learning, "learning", "bg-accent"],
            [untested, "not tested", "bg-rule"],
          ].map(([n, label, dot]) => (
            <div key={label as string}>
              <p className="text-display-sm tabular-nums">{n}</p>
              <p className="flex items-center gap-1.5 text-[0.875rem] text-graphite">
                <span aria-hidden className={`size-2 rounded-full ${dot}`} />
                {label}
              </p>
            </div>
          ))}
        </div>
      </section>

      <ShareSummary p={p} mastery={mastery} checks={checks} />

      <section aria-labelledby="skills-h" className={studioCard + " p-5 sm:p-6"}>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="skills-h" className="text-headline">
            Skills for your goal
          </h2>
          <p className="flex items-center gap-2 text-[0.875rem] text-graphite">
            <span aria-hidden className="h-3.5 w-0.5 bg-ink" /> level your goal needs
          </p>
        </div>
        <ul className="mt-2 divide-y divide-line">
          {p.skills.map((s) => (
            <SkillRow key={s.skill_id} s={s} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="hist-h" className={studioCard + " p-5 sm:p-6"}>
        <h2 id="hist-h" className="text-headline">
          Readiness over time
        </h2>
        <div className="mt-3">
          <ReadinessLine history={p.readiness_history} />
        </div>
      </section>

      {checks && <MasterySection checks={checks} />}

      <section aria-labelledby="tests-h" className={studioCard + " p-5 sm:p-6"}>
        <h2 id="tests-h" className="text-headline">
          Tests
        </h2>
        {p.tests.length === 0 ? (
          <p className="py-3 text-graphite">No tests yet.</p>
        ) : (
          <div className="no-scrollbar overflow-x-auto">
            <table className="mt-2 w-full min-w-[30rem] text-left text-[0.9375rem]">
              <thead className="text-[0.75rem] tracking-[0.05em] text-graphite uppercase">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-bold">Date</th>
                  <th className="py-2 pr-3 font-bold">Type</th>
                  <th className="py-2 pr-3 font-bold">Skill</th>
                  <th className="py-2 text-right font-bold">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[...p.tests].reverse().map((t, i) => (
                  <tr key={i}>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-graphite">{t.date ? shortDate(parseDay(t.date)) : "At setup"}</td>
                    <td className="py-2.5 pr-3">{SOURCE[t.source] ?? humanize(t.source)}</td>
                    <td className="py-2.5 pr-3">{t.name}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <span className="font-bold">{t.correct}</span> of {t.n}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function ShareSummary({ p, mastery, checks }: {
  p: Progress;
  mastery: { loading: boolean; error: string | null; retry: () => void };
  checks: M.Summaries | null;
}) {
  const { data, studentId } = useDashboard();
  const [status, setStatus] = useState<string | null>(null);
  const coding = useAsync(() => codeExercisesApi.list(studentId), [studentId]);
  const loading = mastery.loading || coding.loading;
  const partial = Boolean(mastery.error || coding.error);
  const passed = coding.data?.progress.map(({ exercise_id }) => exercise_id) ?? [];
  const exercises = passed.filter((id) => !expenseTracker.stages.includes(id)).length;
  const project = completedCapstoneStages(passed);
  const atGoal = p.skills.filter((s) => s.mastery >= s.required_level && !UNCONFIRMED.has(s.status));
  const building = p.skills.filter((s) => !(s.mastery >= s.required_level && !UNCONFIRMED.has(s.status)));
  const mastered = masteryEvidenceLines(p.skills, checks?.skills ?? []);
  const text = [
    `My progress on Manabi — learning to become a ${data.overview.goal_name}`,
    ...(partial ? ["Partial summary: some achievement details could not be loaded."] : []),
    `Readiness for this goal: ${pct(p.readiness)}`,
    ...(mastered.length ? ["Passed an unseen mastery check:", ...mastered] : []),
    atGoal.length ? `At goal level (tested): ${atGoal.map((s) => s.name).join(", ")}` : "At goal level (tested): none yet",
    building.length ? `Still building: ${building.map((s) => s.name).join(", ")}` : "All goal skills are at goal level.",
    ...(exercises ? [`Runnable practice completed: ${exercises} ${exercises === 1 ? "exercise" : "exercises"}`] : []),
    ...(project > 0 ? [`Practice project: ${expenseTracker.title} — ${project} of ${expenseTracker.stages.length} stages complete`] : []),
    "Skill levels come from tested answers; mastery is checked on questions I have not seen.",
    `Summary generated ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} · Made with Manabi · ${typeof window !== "undefined" ? window.location.origin : ""}`,
  ].join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied — paste it into your profile, resume or a message.");
    } catch {
      setStatus("Copying didn't work here — select the text above and copy it manually.");
    }
  }

  return (
    <section aria-labelledby="share-h" className={studioCard + " p-5 sm:p-6"}>
      <h2 id="share-h" className="text-headline">
        Share your progress
      </h2>
      <p className="mt-1 text-body-sm text-graphite">A short summary you can paste into LinkedIn, your resume, or a message to a mentor. It lists skills, not your account details.</p>
      {loading && <p role="status" className="mt-2 text-body-sm text-graphite">Loading achievement details…</p>}
      {partial && <ErrorNote message={coding.error ?? mastery.error ?? "Some achievement details could not be loaded."} onRetry={() => {
        if (mastery.error) mastery.retry();
        if (coding.error) coding.retry();
      }} />}
      <pre className="mt-3 overflow-x-auto rounded-field bg-panel p-3 text-[0.875rem] whitespace-pre-wrap">{text}</pre>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={loading} onClick={() => void copy()} className={pillDark + " disabled:opacity-50"}>
          {partial ? "Copy partial summary" : "Copy summary"}
        </button>
        {status && (
          <p role="status" className="text-[0.9375rem] text-graphite">
            {status}
          </p>
        )}
      </div>
    </section>
  );
}

function SkillRow({ s }: { s: SkillMastery }) {
  const met = s.mastery >= s.required_level;
  const unconfirmed = UNCONFIRMED.has(s.status);
  const dot = met && !unconfirmed ? "bg-good" : unconfirmed ? "bg-rule" : "bg-ink";
  const label = met && !unconfirmed ? "At goal level" : statusLabel(s.status);
  return (
    <li className="grid gap-x-6 gap-y-2 py-3.5 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_6.5rem] sm:items-center">
      <div className="min-w-0">
        <p className="font-bold">{s.name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[0.8125rem] text-graphite">
          <span aria-hidden className={`size-2 rounded-full ${dot}`} />
          {label}
          {unconfirmed && (
            <>
              {" · "}
              <Link href="/dashboard/practice" className="font-bold text-accent">
                Take a quick check
              </Link>
            </>
          )}
        </p>
      </div>
      <div className="relative h-2 rounded-full bg-soft" role="img" aria-label={`${s.name}: ${pct(s.mastery)}, goal needs ${pct(s.required_level)}`}>
        <div className={"absolute inset-y-0 left-0 rounded-full " + (met ? "bg-good" : "bg-ink")} style={{ width: pct(s.mastery) }} />
        <div className="absolute -top-1 h-4 w-0.5 bg-ink" style={{ left: pct(s.required_level) }} />
      </div>
      <p className="text-[0.9375rem] sm:text-right">
        <span className="font-bold">{pct(s.mastery)}</span>
        <span className="text-graphite"> / {pct(s.required_level)}</span>
      </p>
    </li>
  );
}

function ReadinessLine({ history }: { history: Progress["readiness_history"] }) {
  if (history.length < 2) {
    return (
      <div className="text-[0.9375rem] text-graphite">
        <p>One plan so far. The line appears after your first test.</p>
      </div>
    );
  }
  const W = 480;
  const H = 120;
  const pad = 8;
  const xs = (i: number) => pad + (i * (W - 2 * pad)) / (history.length - 1);
  const vals = history.map((h) => h.readiness);
  const mid = (Math.min(...vals) + Math.max(...vals)) / 2;
  const span = Math.max(0.2, Math.max(...vals) - Math.min(...vals) + 0.08);
  const lo = Math.max(0, Math.min(1 - span, mid - span / 2));
  const ys = (r: number) => H - pad - ((r - lo) / span) * (H - 2 * pad);
  const path = history.map((h, i) => `${i ? "L" : "M"}${xs(i)},${ys(h.readiness)}`).join(" ");
  return (
    <figure className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-32 w-full" role="img" aria-label={`Readiness over ${history.length} plan versions: ${history.map((h) => pct(h.readiness)).join(", ")}`}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={W} y1={pad + f * (H - 2 * pad)} y2={pad + f * (H - 2 * pad)} stroke="var(--color-rule)" strokeDasharray="3 4" />
        ))}
        <path d={path} fill="none" stroke="var(--color-ink)" strokeWidth={2.5} />
        {history.map((h, i) => (
          <circle key={h.version} cx={xs(i)} cy={ys(h.readiness)} r={4} fill={i === history.length - 1 ? "var(--color-accent)" : "var(--color-ink)"} />
        ))}
      </svg>
      <figcaption className="mt-1 flex justify-between gap-3 text-[0.8125rem] text-graphite">
        <span>
          {triggerLabel(history[0].trigger)}: <span className="font-bold text-ink">{pct(history[0].readiness)}</span>
        </span>
        <span>
          {triggerLabel(history[history.length - 1].trigger)}: <span className="font-bold text-ink">{pct(history[history.length - 1].readiness)}</span>
        </span>
      </figcaption>
    </figure>
  );
}

function MasterySection({ checks }: { checks: M.Summaries }) {
  const done = checks.skills.filter((k) => k.evidence.practice > 0 || k.last_check);
  const mastered = checks.skills.filter((k) => k.status === "mastered").length;
  return (
    <section aria-labelledby="mastery-h" className={studioCard + " p-5 sm:p-6"}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="mastery-h" className="text-headline">
          Skill checks
        </h2>
        {mastered > 0 && (
          <p className="text-[0.9375rem] text-graphite">
            {mastered} skill{mastered === 1 ? "" : "s"} passed the mastery check
          </p>
        )}
      </div>
      {done.length === 0 ? (
        <p className="py-3 text-graphite">No skill checks yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {done.map((k) => (
            <li key={k.skill_id} className="py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="font-bold">{k.name}</p>
                <p className="text-[0.9375rem] text-graphite">
                  {k.status === "mastered" ? "Mastered" : k.last_check ? `Last check: ${CHECK[k.last_check.outcome] ?? "done"}` : "Practising"}
                </p>
              </div>
              <p className="mt-1 text-[0.875rem] text-graphite">
                {k.evidence.practice} practice answer{k.evidence.practice === 1 ? "" : "s"}
                {k.can_check.ok && k.status !== "mastered" ? ". Ready for the mastery check." : "."}
              </p>
              {k.last_check && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-[0.875rem] font-bold underline decoration-rule underline-offset-4">Last mastery check</summary>
                  <div className="mt-2">
                    <MasteryDecisionCard decision={tidyDecision(k.last_check)} />
                  </div>
                </details>
              )}
              {k.covered && k.status !== "mastered" && (
                <Link href="/dashboard/practice" className="mt-2 inline-block text-[0.9375rem] font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
                  {k.can_check.ok ? "Take the mastery check" : "Practise this skill"}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const wholePct = (t: string) => t.replace(/\b0\.\d+\b/g, (x) => `${Math.round(Number(x) * 100)}%`);
const tidyDecision = (d: CheckDecision): CheckDecision => ({
  ...d,
  conditions: d.conditions.map((c) => ({ ...c, label: wholePct(c.label), test: wholePct(c.test) })),
  reasons: d.reasons.map((r) => wholePct(r)),
});

const CHECK: Record<string, string> = { mastered: "passed", almost: "almost, one condition left", not_yet: "not yet" };
