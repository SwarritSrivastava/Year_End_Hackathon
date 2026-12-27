"use client";

import { useState } from "react";
import { adminApi, ApiError, type ResetResult } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ErrorNote, Loading } from "@/components/ui/states";
import { studioCard } from "@/components/studio/styles";
import type { AdminTab } from "./admin-screen";
import { AuditList, btnPrimary, btnSecondary, Card, inputCls, Pill, StatusMark, StepsList } from "./ui";

export function OverviewTab({ go, openTarget, onSignedOut }: { go: (t: AdminTab) => void; openTarget: (t: string) => void; onSignedOut: () => void }) {
  const [round, setRound] = useState(0);
  const o = useAsync(() => adminApi.overview(), [round]);
  const [emb, setEmb] = useState<{ busy: boolean; msg: string | null; error: string | null }>({ busy: false, msg: null, error: null });

  if (o.error) return <ErrorNote message={o.error} onRetry={o.retry} />;
  if (!o.data) return <Loading label="Loading the overview…" />;
  const d = o.data;
  const c = d.counts;
  const e = d.embeddings;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Students with a plan" value={c.students} note={`${c.demo_students} sample students`} onClick={() => go("students")} />
        <Stat label="Skills" value={c.skills} note={`${c.goals} goals use them`} onClick={() => go("skills")} />
        <Stat label="Lessons" value={c.lessons} note="searched by Ask Manabi" onClick={() => go("skills")} />
        <Stat label="Questions" value={c.questions} note={`${c.evidence_events} answers so far`} onClick={() => go("skills")} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Services" id="svc-h" action={<button type="button" className="text-[0.9375rem] font-bold text-accent" onClick={() => setRound((r) => r + 1)}>Check again</button>}>
          <ul className="divide-y divide-rule">
            {d.services.map((s) => (
              <li key={s.name} className="flex items-start gap-3 py-2">
                <StatusMark status={s.ok ? "ok" : "warning"} />
                <div className="min-w-0">
                  <p className="font-bold">
                    {s.name}
                  </p>
                  <p className="text-[0.9375rem] break-words text-graphite">{s.ok ? "Working" : "Not working"}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Lesson search" id="emb-h">
          <p>
            {e.ready} of {e.total} lessons ready
          </p>
          <div className="mt-2">
            <Pill tone={e.ready < e.total ? "warn" : "good"}>{e.ready < e.total ? `${e.total - e.ready} waiting` : "all ready"}</Pill>
          </div>
          {emb.msg && <p className="mt-2 font-bold">{emb.msg}</p>}
          {emb.error && <div className="mt-2"><ErrorNote message={emb.error} /></div>}
          <button
            type="button"
            disabled={emb.busy}
            className={btnSecondary + " mt-3"}
            onClick={async () => {
              setEmb({ busy: true, msg: null, error: null });
              try {
                const r = await adminApi.rebuildEmbeddings(false);
                setEmb({ busy: false, msg: `Built ${r.built} of ${r.needed} needed.`, error: r.error ? `Stopped early: ${r.error}` : null });
                setRound((x) => x + 1);
              } catch (err) {
                setEmb({ busy: false, msg: null, error: err instanceof ApiError ? err.message : "Failed." });
              }
            }}
          >
            {emb.busy ? "Updating…" : e.ready < e.total ? "Update now" : "Check again"}
          </button>
        </Card>
      </div>

      <Card title="LLM calls, last 7 days" id="llm-h">
        {d.llm.length === 0 ? (
          <p className="text-graphite">No LLM calls yet. Ask Manabi a question to see latency and tokens here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[0.9375rem]">
              <thead className="text-[0.8125rem] text-graphite">
                <tr>
                  <th className="py-1 pr-3 font-bold">Used for</th>
                  <th className="py-1 pr-3 font-bold">Calls</th>
                  <th className="py-1 pr-3 font-bold">Failed</th>
                  <th className="py-1 pr-3 font-bold">Median time</th>
                  <th className="py-1 pr-3 font-bold">Slowest 5%</th>
                  <th className="py-1 pr-3 font-bold">Tokens in / out (avg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {d.llm.map((r) => (
                  <tr key={r.purpose}>
                    <td className="py-1.5 pr-3 font-bold">{LLM_PURPOSE[r.purpose] ?? r.purpose}</td>
                    <td className="py-1.5 pr-3">{r.calls}</td>
                    <td className={"py-1.5 pr-3 " + (r.failed ? "text-accent" : "")}>{r.failed}</td>
                    <td className="py-1.5 pr-3">{(r.p50_ms / 1000).toFixed(1)} s</td>
                    <td className="py-1.5 pr-3">{(r.p95_ms / 1000).toFixed(1)} s</td>
                    <td className="py-1.5 pr-3">
                      {r.avg_in.toLocaleString("en-IN")} / {r.avg_out.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card title="Latest changes" id="rec-h" action={<button type="button" onClick={() => go("activity")} className="text-[0.9375rem] font-bold text-accent">Full log</button>}>
          <AuditList items={d.recent} onTarget={openTarget} />
        </Card>
        <ResetCard onSignedOut={onSignedOut} />
      </div>
    </div>
  );
}

const LLM_PURPOSE: Record<string, string> = {
  buddy_chat: "Ask Manabi",
  chat: "Other chat",
  diagnostic_note: "Diagnostic note",
  goal_parsing: "Reading a typed goal",
  answer_grading: "Checking written answers",
};

function Stat({ label, value, note, onClick }: { label: string; value: number | string; note: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={studioCard + " p-4 text-left hover:bg-panel-hover"}>
      <p className="text-label text-graphite">{label}</p>
      <p className="mt-1 text-display-sm tabular-nums">{value}</p>
      <p className="text-body-sm text-graphite">{note}</p>
    </button>
  );
}

function ResetCard({ onSignedOut }: { onSignedOut: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ResetResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <Card title="Reset data" id="reset-h">
      <p className="text-[0.9375rem]">
        Restores all students, plans and scores to the starting data. This can&apos;t be undone.
      </p>
      {!result && (
        <form
          className="mt-3 space-y-2"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setBusy(true);
            setError(null);
            try {
              setResult(await adminApi.reset());
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Reset failed.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label htmlFor="rst" className="block font-bold">
            Type RESET to confirm
          </label>
          <input id="rst" value={typed} onChange={(ev) => setTyped(ev.target.value)} className={inputCls} autoComplete="off" />
          {error && <ErrorNote message={error} />}
          <button type="submit" disabled={busy || typed !== "RESET"} className={btnPrimary}>
            {busy ? "Resetting…" : "Reset all data"}
          </button>
        </form>
      )}
      {result && (
        <div className="mt-3 space-y-3" role="status">
          <StepsList steps={result.steps} />
          {result.signed_out && (
            <>
              <p className="font-bold">Done. Please sign in again.</p>
              <button type="button" onClick={onSignedOut} className={btnSecondary}>
                Sign in again
              </button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
