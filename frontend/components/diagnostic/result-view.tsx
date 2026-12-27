"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { phi } from "@/lib/mastery/irt";
import { SPEED_EXPLAINER } from "@/components/tests/timers";
import { pageTitle, pillDark, studioCard } from "@/components/studio/styles";
import { diagnosticApi, type DiagnosticResult, type PlanStep, type SkillResult, type SkillResultStatus } from "@/lib/api";
import { ExplainInMyLanguage } from "@/components/dashboard/explain-in-language";
import { MAX_TRANSLATION_CHARS } from "@/lib/content/practice-translation";

const pct = (x: number) => `${Math.min(99, Math.round(x * 100))}%`;

const STATUS: Record<SkillResultStatus, { label: string; tone: "strong" | "mid" | "weak" | "muted" }> = {
  demonstrated: { label: "Already there", tone: "strong" },
  likely_met_low_evidence: { label: "Looks strong", tone: "strong" },
  developing: { label: "Partly there", tone: "mid" },
  weak: { label: "Needs basics", tone: "weak" },
  skipped: { label: "Skipped for now", tone: "muted" },
  not_covered: { label: "Not tested yet", tone: "muted" },
  not_reached: { label: "Time ran out", tone: "muted" },
};

const ACTION: Record<PlanStep["action"], string> = {
  foundation: "Basics first",
  practice: "Practice",
  assess: "Quick check",
  skip: "Skip",
};

const STATE_LABEL: Record<NonNullable<SkillResult["state"]>, string> = {
  above_bar: "Above the bar",
  below_bar: "Below the bar",
  uncertain: "Not sure yet",
  inferred_above: "Inferred above, not tested",
  inferred_below: "Inferred below, not tested",
  not_reached: "Time ran out",
  not_covered: "Not tested yet",
};

export function calibrationLabel(c: number) {
  return c <= 0.1 ? "very well judged" : c <= 0.2 ? "well judged" : c <= 0.3 ? "sometimes off" : "often off";
}

const CLAIM_LABEL = (c: number) => (c < 0.2 ? "Haven't used it" : c < 0.5 ? "Know the basics" : c < 0.75 ? "Comfortable" : "Strong");

export function plainSummary(r: DiagnosticResult) {
  const strong = r.skills.filter((s) => (s.state ? s.state === "above_bar" : s.status === "demonstrated")).map((s) => s.name);
  const leaning = r.skills.filter((s) => s.state === "uncertain" && (s.p_above ?? 0) >= 0.5).map((s) => s.name);
  const first = r.plan_start.find((p) => p.action !== "skip");
  return [
    strong.length ? `Above the goal bar already: ${strong.join(", ")}.` : "No skill is clearly above the goal bar yet.",
    leaning.length ? `Leaning above but not sure yet: ${leaning.join(", ")}.` : "",
    first ? `Plan starts with ${first.name} (${ACTION[first.action].toLowerCase()}).` : "Nothing urgent to fix; the plan moves straight to goal-level work.",
    `Readiness for this goal: ${pct(r.readiness_after)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function ResultView({ studentId, result }: { studentId: string; result: DiagnosticResult }) {
  const mins = Math.max(1, Math.round(result.elapsed_sec / 60));
  const mismatches = result.skills.filter((s) => s.claim_vs_test === "higher" || s.claim_vs_test === "lower");
  const summary = plainSummary(result);

  return (
    <article aria-labelledby="result-heading">
      <h1 id="result-heading" tabIndex={-1} className={pageTitle + " focus:outline-none"}>
        Here&apos;s where you stand
      </h1>
      <p className="mt-2 text-graphite">
        {result.answered} questions in about {mins} min
        {result.stop_reason === "time_budget" ? ", stopped at the time limit" : result.stop_reason === "item_cap" ? ", stopped at the question limit" : ""}. Goal:{" "}
        <span className="font-bold text-ink">{result.goal_name}</span>.
      </p>

      <Readiness before={result.readiness_before} after={result.readiness_after} />

      {summary.length <= MAX_TRANSLATION_CHARS && (
        <div className="mt-4">
          <ExplainInMyLanguage studentId={studentId} text={summary} />
        </div>
      )}

      <BuddyNote studentId={studentId} result={result} />

      <section aria-labelledby="skills-heading" className="mt-10">
        <h2 id="skills-heading" className="text-headline">
          Skill by skill
        </h2>
        <p className="mt-1 text-[0.9375rem] text-graphite">
          The filled bar is your estimate after the test and the light band is how unsure it still is. The red line is what the goal needs. The small notch is
          the starting guess from your own rating, which never counts as proof.
        </p>
        <ul className={studioCard + " mt-4 divide-y divide-line"}>
          {result.skills.map((s) => (
            <SkillRow key={s.skill_id} s={s} names={Object.fromEntries(result.skills.map((x) => [x.skill_id, x.name]))} />
          ))}
        </ul>
      </section>

      <Patterns result={result} />

      {result.speed && <SpeedNote speed={result.speed} title="Speed counted a little" />}

      {mismatches.length > 0 && (
        <section aria-labelledby="claims-heading" className="mt-10">
          <h2 id="claims-heading" className="text-headline">
            Your self-rating vs the test
          </h2>
          <ul className="mt-3 space-y-3">
            {mismatches.map((s) => (
              <li key={s.skill_id} className={studioCard + " px-5 py-4"}>
                <p className="font-bold">{s.name}</p>
                <p className="mt-1 text-graphite">
                  You said &ldquo;{CLAIM_LABEL(s.claimed!)}&rdquo;; the test puts you at {pct(s.mastery)}.{" "}
                  {s.claim_vs_test === "higher"
                    ? "We'll go with the test and start a little lower. If it was a bad day, a quick re-check in week 2 moves you up fast."
                    : "Better than you thought. We won't make you redo the basics."}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {mismatches.length === 0 && result.skills.some((s) => s.claimed !== null && s.claim_vs_test === "matches") && (
        <p className="mt-6 text-graphite">Your self-ratings matched the test closely. Good read on yourself.</p>
      )}

      <section aria-labelledby="plan-heading" className="mt-10">
        <h2 id="plan-heading" className="text-headline">
          Where your plan starts now
        </h2>
        {result.plan_changes.length > 0 ? (
          <div className="mt-3 rounded-field border-l-4 border-accent bg-accent-wash px-4 py-3">
            <p className="font-bold">What the test changed</p>
            <ul className="mt-1 space-y-0.5">
              {result.plan_changes.map((c) => (
                <li key={c.skill_id}>
                  {c.name}: {ACTION[c.before].toLowerCase()} → <span className="font-bold">{ACTION[c.after].toLowerCase()}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-2 text-graphite">The test confirmed your own rating, so the order is the same as our first guess.</p>
        )}
        <ol className="mt-4 space-y-3">
          {result.plan_start.map((p, i) => (
            <li key={p.skill_id} className={studioCard + " flex gap-4 px-5 py-4 " + (p.action === "skip" ? "border-dashed" : "")}>
              <span className={"text-[1.25rem] font-extrabold " + (p.action === "skip" ? "text-graphite" : "")}>{p.action === "skip" ? "–" : i + 1}</span>
              <div>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className={"font-bold " + (p.action === "skip" ? "text-graphite line-through decoration-rule" : "")}>{p.name}</span>
                  <span className="rounded-full border border-rule px-2.5 py-0.5 text-[0.8125rem] font-bold">{ACTION[p.action]}</span>
                </p>
                <p className="mt-1 text-graphite">{p.why}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-rule pt-6">
        <Link href="/dashboard" className={pillDark}>
          Open my plan
        </Link>
      </div>
      <p className="mt-3 text-[0.9375rem] text-graphite">Results are saved. Your skill path and day-by-day schedule are built from them.</p>
    </article>
  );
}

function Readiness({ before, after }: { before: number; after: number }) {
  const delta = Math.round((after - before) * 100);
  return (
    <section aria-labelledby="readiness-heading" className="mt-8 rounded-card bg-sage-container p-5 sm:p-6">
      <h2 id="readiness-heading" className="text-graphite">
        Ready for this goal
      </h2>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
        <span className="text-[2.75rem] leading-none font-extrabold">{pct(after)}</span>
        <span className="text-graphite">
          {delta === 0 ? "same as before the test" : `${delta > 0 ? "up" : "down"} ${Math.abs(delta)} points from before the test (${pct(before)})`}
        </span>
      </p>
      <div className="relative mt-4 h-3 rounded-full bg-rule" aria-hidden>
        <div className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: pct(after) }} />
        <div className="absolute -top-1 h-5 w-0.5 bg-graphite" style={{ left: pct(before) }} />
      </div>
      <p className="mt-3 text-[0.9375rem] text-graphite">Share of the level this goal needs, across its main skills: the same number as your plan and Progress page. Your own rating is weak evidence, so the test counts more.</p>
    </section>
  );
}

function BuddyNote({ studentId, result }: { studentId: string; result: DiagnosticResult }) {
  const [state, setState] = useState<{ kind: "loading" } | { kind: "ok"; text: string } | { kind: "failed"; message: string }>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const { text } = await diagnosticApi.getSummary(studentId, result.session_id);
      setState({ kind: "ok", text });
    } catch (e) {
      setState({ kind: "failed", message: e instanceof Error ? e.message : "Manabi’s note is unavailable." });
    }
  }, [studentId, result.session_id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-labelledby="note-heading" aria-busy={state.kind === "loading"} className={studioCard + " mt-6 p-5"}>
      <h2 id="note-heading" className="font-bold">
        From Manabi
      </h2>
      {state.kind === "loading" && (
        <div role="status" className="mt-3 space-y-2">
          <span className="sr-only">Writing a short note about your results…</span>
          <div className="h-3.5 w-full animate-pulse rounded bg-chalk" />
          <div className="h-3.5 w-11/12 animate-pulse rounded bg-chalk" />
          <div className="h-3.5 w-2/3 animate-pulse rounded bg-chalk" />
        </div>
      )}
      {state.kind === "ok" && <p className="mt-2">{state.text}</p>}
      {state.kind === "failed" && (
        <div className="mt-2">
          <p>{plainSummary(result)}</p>
          <p className="mt-3 text-[0.9375rem] text-graphite">
            {state.message} This is the plain summary; your results and plan don&apos;t depend on it.{" "}
            <button type="button" onClick={() => void load()} className="font-bold text-ink underline underline-offset-4">
              Try the note again
            </button>
          </p>
        </div>
      )}
    </section>
  );
}

export function SpeedNote({ speed, title = "Speed" }: { speed: NonNullable<DiagnosticResult["speed"]>; title?: string }) {
  const timed = speed.fast + speed.slow + speed.normal;
  if (!timed) return null;
  return (
    <section aria-labelledby="speed-heading" className="mt-10">
      <h2 id="speed-heading" className="text-headline">
        {title}
      </h2>
      <p className="mt-2">
        <span className="font-bold">{speed.fast}</span> quick right answer{speed.fast === 1 ? "" : "s"},{" "}
        <span className="font-bold">{speed.slow}</span> slow answer{speed.slow === 1 ? "" : "s"}, {speed.normal} at a normal pace.
      </p>
      {speed.per_skill.length > 0 && (
        <ul className="mt-2 space-y-1 text-[0.9375rem]">
          {speed.per_skill.map((p) => (
            <li key={p.skill_id}>
              <span className="font-bold">{p.name}:</span>{" "}
              {[p.fast ? `${p.fast} quick (a little up)` : "", p.slow ? `${p.slow} slow (a little down)` : ""].filter(Boolean).join(", ")}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 rounded-field border border-rule bg-surface px-4 py-3 text-[0.9375rem] text-graphite">{SPEED_EXPLAINER}</p>
    </section>
  );
}

function Patterns({ result }: { result: DiagnosticResult }) {
  const pats = result.skills.flatMap((s) => (s.misconceptions ?? []).map((m) => ({ ...m, skill: s.name })));
  if (!pats.length && (result.calibration === null || result.calibration === undefined)) return null;
  return (
    <section aria-labelledby="patterns-heading" className="mt-10">
      <h2 id="patterns-heading" className="text-headline">
        Patterns in your answers
      </h2>
      {pats.length > 0 ? (
        <ul className="mt-3 space-y-3">
          {pats.map((m) => (
            <li key={m.id} className="rounded-panel border-l-4 border-accent bg-surface px-5 py-4 border border-line">
              <p className="text-[0.875rem] font-bold text-graphite">{m.skill}</p>
              <p className="mt-1 font-bold">&ldquo;{m.text}&rdquo;</p>
              <p className="mt-1 text-[0.9375rem] text-graphite">
                Your wrong answers kept matching this idea. Practice opens with a question built to untangle it; a skill can&apos;t be marked mastered while it is live.
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-graphite">No repeated wrong idea showed up. One-off slips don&apos;t count as a pattern.</p>
      )}
      {result.calibration !== null && result.calibration !== undefined && (
        <p className="mt-4 rounded-field border border-rule bg-surface px-4 py-3">
          <span className="font-bold">How well you know what you know: {calibrationLabel(result.calibration)}.</span>{" "}
          <span className="text-graphite">
            Calibration score {result.calibration.toFixed(2)} (0 is perfect): how closely your Sure / Not sure / Guessing taps matched whether you were right.
          </span>
        </p>
      )}
    </section>
  );
}

function SkillRow({ s, names }: { s: SkillResult; names: Record<string, string> }) {
  const leaning = s.state === "uncertain" && (s.p_above ?? 0) >= 0.5;
  const st = { ...STATUS[s.status], label: leaning ? "Leaning above, not sure yet" : s.state ? STATE_LABEL[s.state] : STATUS[s.status].label };
  const tested = s.n_items > 0;
  const pre = s.skip_reason?.split(":")[1];
  const detail = tested
    ? `${s.n_correct} of ${s.n_items} right${s.p_above !== undefined ? ` · ${pct(s.p_above)} likely above the bar` : ""}`
    : s.state === "inferred_above" || s.state === "inferred_below"
      ? `From ${(s.inferred_from ?? []).map((x) => names[x] ?? x).join(", ")} via the prerequisite graph`
      : s.status === "skipped"
      ? `Needs ${names[pre ?? ""] ?? "a basic skill"} first`
      : s.status === "not_covered"
        ? "No checked questions yet; level is your own rating"
        : "Section not reached";
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-bold">{s.name}</p>
        <p className="text-[0.9375rem]">
          <span
            className={
              "mr-2 rounded-full px-2.5 py-0.5 text-[0.8125rem] font-bold " +
              (st.tone === "strong"
                ? "bg-ink text-white"
                : st.tone === "weak"
                  ? "bg-accent-wash text-accent-strong"
                  : st.tone === "mid"
                    ? "border border-ink"
                    : "border border-dashed border-graphite text-graphite")
            }
          >
            {st.label}
          </span>
          <span className="text-graphite">{detail}</span>
        </p>
      </div>
      <div
        className="relative mt-3 h-2.5 rounded-full bg-chalk"
        role="img"
        aria-label={`${s.name}: ${tested ? `now ${pct(s.mastery)}` : `estimated ${pct(s.mastery)}`}, goal needs ${pct(s.required_level)}, first guess was ${pct(s.prior)}`}
      >
        {s.theta !== undefined && s.se !== undefined && tested && (
          <div
            className="absolute inset-y-0 rounded-full bg-ink/15"
            style={{ left: pct(phi(s.theta - s.se)), width: `${Math.max(0, Math.min(99, Math.round(phi(s.theta + s.se) * 100)) - Math.min(99, Math.round(phi(s.theta - s.se) * 100)))}%` }}
          />
        )}
        <div className={"absolute inset-y-0 left-0 rounded-full " + (tested ? "bg-ink" : "bg-graphite/40")} style={{ width: pct(s.mastery) }} />
        <div className="absolute -top-1.5 h-5.5 w-0.5 bg-danger" style={{ left: pct(s.required_level) }} />
        <div className="absolute -bottom-2 size-0 -translate-x-1/2 border-x-[5px] border-b-[6px] border-x-transparent border-b-graphite" style={{ left: pct(s.prior) }} />
      </div>
      <p className="mt-3 flex flex-wrap gap-x-4 text-[0.875rem] text-graphite">
        <span>
          {tested ? "Now" : "Estimate"} <span className="font-bold text-ink">{pct(s.mastery)}</span>
        </span>
        <span>Goal needs {pct(s.required_level)}</span>
        <span>Before the test {pct(s.prior)}</span>
        {s.claimed !== null && <span>You said: {CLAIM_LABEL(s.claimed)}</span>}
      </p>
      {s.evidence && (tested || s.evidence.prior_sources.length > 0) && (
        <p className="mt-1 text-[0.8125rem] text-graphite">
          Evidence: {s.evidence.tested} tested answer{s.evidence.tested === 1 ? "" : "s"}
          {s.evidence.prior_sources.length > 0 ? ` · starting point from ${s.evidence.prior_sources.join(", ")} (not used for certification)` : ""}
        </p>
      )}
    </li>
  );
}
