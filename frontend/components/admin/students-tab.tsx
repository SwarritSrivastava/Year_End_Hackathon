"use client";

import { useEffect, useMemo, useState } from "react";
import {
  adminApi,
  ApiError,
  type AdminContent,
  type AdminProfileChanges,
  type AdminSaveResult,
  type AdminStudentDetail,
  type AdminWhatIf,
  type EvidenceInput,
  type EvidenceResult,
} from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { EmptyNote, ErrorNote, Loading } from "@/components/ui/states";
import { pct, stamp } from "@/components/dashboard/format";
import { AuditList, btnPrimary, btnQuiet, btnSecondary, Card, Field, inputCls, Pill, PlanChange, Readiness, trigger } from "./ui";

type Names = Record<string, string>;

export function StudentsTab({ focus }: { focus: string | null }) {
  const [round, setRound] = useState(0);
  const list = useAsync(() => adminApi.students(), [round]);
  const content = useAsync(() => adminApi.content(), []);
  const [open, setOpen] = useState<string | null>(focus);
  const [q, setQ] = useState("");
  useEffect(() => {
    if (focus) setOpen(focus);
  }, [focus]);
  useEffect(() => {
    if (!open && list.data?.length) setOpen(list.data[0].student_id);
  }, [list.data, open]);

  const rows = (list.data ?? []).filter((s) => !q.trim() || `${s.name} ${s.email} ${s.goal_name}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
      <section aria-labelledby="st-h">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="st-h" className="text-xl font-extrabold">
            Students
          </h2>
          <span className="text-[0.875rem] text-graphite">{list.data ? `${list.data.length} with a profile` : ""}</span>
        </div>
        <label htmlFor="sq" className="sr-only">
          Filter students
        </label>
        <input id="sq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name, email or goal" className={inputCls + " mt-3"} />
        {list.loading && !list.data && <Loading label="Loading students…" />}
        {list.error && <ErrorNote message={list.error} onRetry={list.retry} />}
        {list.data?.length === 0 && <EmptyNote>No student has finished setup yet.</EmptyNote>}
        {rows.length > 0 && (
          <ul className="mt-3 max-h-[44rem] divide-y divide-rule overflow-y-auto rounded-panel bg-surface border border-line">
            {rows.map((s) => (
              <li key={s.student_id}>
                <button
                  type="button"
                  onClick={() => setOpen(s.student_id)}
                  aria-current={open === s.student_id ? "true" : undefined}
                  className={"w-full px-4 py-3 text-left hover:bg-chalk " + (open === s.student_id ? "bg-chalk shadow-[inset_3px_0_0_var(--color-accent)]" : "")}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-bold">{s.name}</span>
                    <span className="text-[0.9375rem] font-bold">{pct(s.readiness)}</span>
                  </span>
                  <span className="block text-[0.875rem] text-graphite">
                    {s.goal_name}
                    {s.hours_per_week !== null && ` · ${s.hours_per_week} h a week`}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {s.persona_id && <Pill>demo</Pill>}
                    {s.plan_version && <Pill tone="info">plan v{s.plan_version}</Pill>}
                    {s.last_trigger && s.last_trigger !== "generate" && <Pill>{trigger(s.last_trigger)}</Pill>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Selected student">
        {open && content.data ? (
          <StudentPanel key={open} id={open} content={content.data} onChanged={() => setRound((r) => r + 1)} />
        ) : content.error ? (
          <ErrorNote message={content.error} onRetry={content.retry} />
        ) : (
          <p className="rounded-panel border border-dashed border-rule px-5 py-6 text-graphite">Pick a student to see and edit their profile, scores and plan.</p>
        )}
      </section>
    </div>
  );
}

type Sub = "profile" | "scores" | "simulate" | "plan";

function StudentPanel({ id, content, onChanged }: { id: string; content: AdminContent; onChanged: () => void }) {
  const [round, setRound] = useState(0);
  const detail = useAsync(() => adminApi.student(id), [id, round]);
  const [sub, setSub] = useState<Sub>("profile");
  const refresh = () => {
    setRound((r) => r + 1);
    onChanged();
  };
  if (detail.error) return <ErrorNote message={detail.error} onRetry={detail.retry} />;
  if (!detail.data) return <Loading label="Loading the student…" />;
  const d = detail.data;
  const goalName = content.goals.find((g) => g.goal_id === d.profile.goal_id)?.name ?? d.profile.goal_id;
  const names: Names = Object.fromEntries(content.skills.map((k) => [k.skill_id, k.name]));

  return (
    <div className="space-y-4">
      <div className="rounded-panel bg-surface p-5 border border-line">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold">{d.name}</h2>
            <p className="text-graphite">
              {d.email} · {goalName}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[0.875rem] text-graphite">Ready for the goal</p>
            <p className="text-2xl font-extrabold">{pct(d.progress.readiness)}</p>
            <p className="text-[0.8125rem] text-graphite">plan v{d.plan.version}</p>
          </div>
        </div>
        <div role="tablist" aria-label="Student sections" className="mt-4 flex gap-1 overflow-x-auto border-b border-rule">
          {(
            [
              ["profile", "Profile"],
              ["scores", "Scores and evidence"],
              ["simulate", "Simulate a quiz"],
              ["plan", "Plan and history"],
            ] as [Sub, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={sub === k}
              onClick={() => setSub(k)}
              className={"-mb-px h-10 shrink-0 border-b-[3px] px-3 text-[0.9375rem] font-bold whitespace-nowrap " + (sub === k ? "border-accent" : "border-transparent text-graphite hover:text-ink")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {sub === "profile" && <ProfileForm d={d} content={content} names={names} onSaved={refresh} />}
      {sub === "scores" && <ScoresPanel d={d} content={content} names={names} onSaved={refresh} />}
      {sub === "simulate" && <SimulatePanel d={d} names={names} />}
      {sub === "plan" && <PlanPanel d={d} />}
    </div>
  );
}

function SaveResultBox({ r, names }: { r: AdminSaveResult; names: Names }) {
  return (
    <div role="status" className="space-y-3 rounded-panel border-2 border-ink bg-surface p-4">
      <p className="font-extrabold">
        Saved: plan v{r.version}. Readiness <Readiness before={r.readiness_before} after={r.readiness_after} />
      </p>
      <PlanChange diff={r.diff} skills={names} />
      <p className="text-[0.875rem] text-graphite">The student sees &ldquo;Your plan was just updated&rdquo; within a few seconds.</p>
    </div>
  );
}

type FormProps = { d: AdminStudentDetail; content: AdminContent; names: Names; onSaved: () => void };

function ProfileForm({ d, content, names, onSaved }: FormProps) {
  const p = d.profile;
  const [goal, setGoal] = useState(p.goal_id);
  const [hours, setHours] = useState(p.constraints.hours_per_week);
  const [ratings, setRatings] = useState<Record<string, number>>(p.self_declared_skills ?? {});
  const [scores, setScores] = useState(p.diagnostic_scores ?? []);
  const [added, setAdded] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdminSaveResult | null>(null);

  async function save() {
    const changes: AdminProfileChanges = { goal_id: goal, hours_per_week: hours, self_declared_skills: ratings, diagnostic_scores: scores };
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await adminApi.saveStudent(d.student_id, changes));
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  const numberCls = "h-10 w-24 rounded-field border border-rule px-2 text-right";
  return (
    <Card>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Goal" id="g">
          <select id="g" value={goal} onChange={(e) => setGoal(e.target.value)} className={inputCls}>
            {content.goals.map((g) => (
              <option key={g.goal_id} value={g.goal_id}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Study hours per week" id="h">
          <input id="h" type="number" min={0} max={40} value={hours} onChange={(e) => setHours(Number(e.target.value))} className={inputCls} />
        </Field>
      </div>

      <h4 className="mt-5 font-bold">Self-rated skills</h4>
      <p className="text-[0.875rem] text-graphite">0 to 1. These count much less than test scores.</p>
      <ul className="mt-2 divide-y divide-rule">
        {Object.entries(ratings).map(([k, v]) => (
          <li key={k} className="flex items-center justify-between gap-3 py-1.5">
            <label htmlFor={`ss-${k}`}>{names[k] ?? k}</label>
            <span className="flex items-center gap-2">
              <input id={`ss-${k}`} type="number" step={0.05} min={0} max={1} value={v} onChange={(e) => setRatings((m) => ({ ...m, [k]: Number(e.target.value) }))} className={numberCls} />
              <button type="button" className={btnQuiet} onClick={() => setRatings((m) => Object.fromEntries(Object.entries(m).filter(([x]) => x !== k)))}>
                Remove
              </button>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2">
        <label htmlFor="ssadd" className="sr-only">
          Add a self-rated skill
        </label>
        <select id="ssadd" value={added} onChange={(e) => setAdded(e.target.value)} className={inputCls + " !w-auto flex-1"}>
          <option value="">Add a self-rated skill…</option>
          {content.skills
            .filter((x) => !(x.skill_id in ratings))
            .map((x) => (
              <option key={x.skill_id} value={x.skill_id}>
                {x.name}
              </option>
            ))}
        </select>
        <button
          type="button"
          className={btnSecondary}
          disabled={!added}
          onClick={() => {
            setRatings((m) => ({ ...m, [added]: 0.5 }));
            setAdded("");
          }}
        >
          Add
        </button>
      </div>

      <h4 className="mt-6 font-bold">Starting test scores</h4>
      <p className="text-[0.875rem] text-graphite">Share of questions right (0 to 1).</p>
      {scores.length === 0 ? (
        <p className="mt-2 text-graphite">No scores yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-rule">
          {scores.map((x, i) => (
            <li key={x.skill_id} className="flex items-center justify-between gap-3 py-1.5">
              <label htmlFor={`sc-${i}`}>
                {names[x.skill_id] ?? x.skill_id} <span className="text-[0.8125rem] text-graphite">({x.n_items} questions)</span>
              </label>
              <input
                id={`sc-${i}`}
                type="number"
                step={0.05}
                min={0}
                max={1}
                value={x.score}
                onChange={(e) => setScores((all) => all.map((y, j) => (j === i ? { ...y, score: Number(e.target.value) } : y)))}
                className={numberCls}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 space-y-3">
        {error && <ErrorNote message={error} />}
        <button type="button" disabled={busy} className={btnPrimary} onClick={() => void save()}>
          {busy ? "Saving…" : "Save and update the plan"}
        </button>
        {result && <SaveResultBox r={result} names={names} />}
      </div>
    </Card>
  );
}

const SOURCES: [EvidenceInput["source"], string][] = [
  ["quiz", "Quiz"],
  ["mock_test", "Timed mock test"],
  ["project_checkpoint", "Project checkpoint"],
  ["exercise", "Exercise set"],
];

function ScoresPanel({ d, content, names, onSaved }: FormProps) {
  const goalSkills = useMemo(() => d.progress.skills.map((s) => s.skill_id), [d.progress]);
  const ordered = [...content.skills].sort((a, b) => Number(goalSkills.includes(b.skill_id)) - Number(goalSkills.includes(a.skill_id)));
  const [skill, setSkill] = useState(goalSkills[0] ?? content.skills[0]?.skill_id ?? "");
  const [correct, setCorrect] = useState(3);
  const [total, setTotal] = useState(10);
  const [source, setSource] = useState<EvidenceInput["source"]>("quiz");
  const [label, setLabel] = useState("Weekly quiz");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EvidenceResult | null>(null);

  return (
    <div className="space-y-4">
      <Card title="Skill levels and their evidence" id="ev-h">
        {!d.progress.skills.length ? (
          <p className="text-graphite">No goal skills yet.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {d.progress.skills.map((k) => (
              <li key={k.skill_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-bold">{k.name}</span>
                  <span className="block text-[0.8125rem] text-graphite">
                    from {k.evidence_source} · {k.evidence_strength} evidence
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <MasteryBar value={k.mastery} need={k.required_level} />
                  <span className="w-24 text-right text-[0.9375rem]">
                    {pct(k.mastery)} <span className="text-graphite">/ {pct(k.required_level)}</span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {d.evidence.length > 0 && (
          <p className="mt-3 text-[0.9375rem] text-graphite">
            Answers on record: {d.evidence.map((e) => `${e.source} ${e.correct}/${e.n}`).join(" · ")}
          </p>
        )}
      </Card>

      <Card title="Record an assessed score" id="rec-h">
        <p className="text-[0.9375rem] text-graphite">The plan updates straight away.</p>
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            setResult(null);
            try {
              setResult(await adminApi.addEvidence(d.student_id, { skill_id: skill, correct, total, source, label }));
              onSaved();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Could not record the score.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Skill" id="ev-s">
            <select id="ev-s" value={skill} onChange={(e) => setSkill(e.target.value)} className={inputCls}>
              {ordered.map((x) => (
                <option key={x.skill_id} value={x.skill_id}>
                  {x.name}
                  {goalSkills.includes(x.skill_id) ? " (goal skill)" : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Kind" id="ev-k">
            <select id="ev-k" value={source} onChange={(e) => setSource(e.target.value as EvidenceInput["source"])} className={inputCls}>
              {SOURCES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Label" id="ev-l">
            <input id="ev-l" value={label} onChange={(e) => setLabel(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Correct" id="ev-c">
            <input id="ev-c" type="number" min={0} max={total} value={correct} onChange={(e) => setCorrect(Number(e.target.value))} className={inputCls} />
          </Field>
          <Field label="Out of" id="ev-t">
            <input id="ev-t" type="number" min={1} max={50} value={total} onChange={(e) => setTotal(Number(e.target.value))} className={inputCls} />
          </Field>
          <div className="flex items-end">
            <button type="submit" disabled={busy || !skill} className={btnPrimary + " w-full"}>
              {busy ? "Recording…" : `Record ${correct}/${total}`}
            </button>
          </div>
        </form>
        {error && <div className="mt-3"><ErrorNote message={error} /></div>}
        {result && (
          <div role="status" className="mt-4 space-y-3 rounded-panel border-2 border-ink p-4">
            <p className="font-extrabold">
              Recorded. Plan v{result.version}, readiness now {pct(result.readiness_after)}.
            </p>
            <PlanChange diff={result.diff} skills={names} />
          </div>
        )}
      </Card>
    </div>
  );
}

function MasteryBar({ value, need }: { value: number; need: number }) {
  return (
    <span aria-hidden className="relative hidden h-2.5 w-32 rounded-full bg-chalk sm:block">
      <span className={"absolute inset-y-0 left-0 rounded-full " + (value >= need ? "bg-good" : "bg-accent")} style={{ width: `${Math.round(value * 100)}%` }} />
      <span className="absolute -top-1 h-4.5 w-0.5 bg-ink" style={{ left: `${Math.round(need * 100)}%` }} />
    </span>
  );
}

function SimulatePanel({ d, names }: { d: AdminStudentDetail; names: Names }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<{ strong: AdminWhatIf; weak: AdminWhatIf } | null>(null);
  return (
    <Card title="Strong or weak quiz" id="sim-h">
      <p className="text-[0.9375rem] text-graphite">
        What would happen after a 10-question quiz on their two largest gaps. Nothing is saved.
      </p>
      <button
        type="button"
        disabled={busy}
        className={btnPrimary + " mt-3"}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const [strong, weak] = await Promise.all([adminApi.whatIf(d.student_id, "strong"), adminApi.whatIf(d.student_id, "weak")]);
            setRes({ strong, weak });
          } catch (e) {
            setError(e instanceof ApiError ? e.message : "Simulation failed.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Simulating…" : res ? "Run again" : "Run both"}
      </button>
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}
      {res && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {(["strong", "weak"] as const).map((k) => {
            const w = res[k];
            return (
              <div key={k} className={"rounded-panel p-4 ring-2 " + (k === "strong" ? "ring-good" : "ring-accent")}>
                <p className="text-lg font-extrabold">{k === "strong" ? "After a strong quiz" : "After a weak quiz"}</p>
                <p className="text-[0.9375rem] text-graphite">{w.quiz.map((q) => `${names[q.skill_id] ?? q.skill_id} ${q.correct}/${q.n}`).join(" · ")}</p>
                <p className="mt-2">
                  Readiness <Readiness before={d.progress.readiness} after={w.readiness_after} />
                </p>
                <div className="mt-2">
                  <PlanChange diff={w.diff} skills={names} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function PlanPanel({ d }: { d: AdminStudentDetail }) {
  return (
    <div className="space-y-4">
      <Card title={`Skill path (v${d.plan.version})`} id="pl-h">
        <ol className="divide-y divide-rule">
          {d.plan.plan.path.map((s) => (
            <li key={s.skill_id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
              <span>
                <b>
                  {s.order}. {s.name}
                </b>{" "}
                <span className="text-[0.875rem] text-graphite">{s.status === "done" ? "at goal level" : s.status}</span>
              </span>
              <span className="text-[0.9375rem] text-graphite">
                {pct(s.mastery)} / {pct(s.required_level)}
              </span>
            </li>
          ))}
        </ol>
      </Card>
      <Card title="Plan versions" id="pv-h">
        <ol className="space-y-3">
          {d.versions.map((v) => (
            <li key={v.version} className="border-l-2 border-rule pl-3">
              <p className="font-bold">
                v{v.version} · {trigger(v.trigger)} <span className="text-[0.8125rem] font-normal text-graphite">{stamp(v.created_at)} · readiness {pct(v.readiness)}</span>
              </p>
              {v.reasons.length > 0 && (
                <ul className="list-disc pl-5 text-[0.875rem] text-graphite">
                  {v.reasons.slice(0, 3).map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </Card>
      <Card title="Admin changes to this student" id="ah-h">
        <AuditList items={d.history} />
      </Card>
    </div>
  );
}
