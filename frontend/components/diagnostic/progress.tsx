import type { DiagnosticProgress, DiagnosticSession, SkillProgress } from "@/lib/api";

export function minutesLeft(p: DiagnosticProgress) {
  const left = Math.max(0, Math.round((p.budget_sec - p.elapsed_sec) / 60));
  return left <= 1 ? "about a minute left" : `about ${left} min left`;
}

export function SectionList({
  session,
  progress,
  onJump,
  log = [],
  openQid = null,
  onReview,
  onCurrent,
}: {
  session: DiagnosticSession;
  progress: DiagnosticProgress;
  onJump?: (skillId: string) => void;
  log?: { qid: string; skill_id: string; skipped: boolean }[];
  openQid?: string | null;
  onReview?: (qid: string) => void;
  onCurrent?: () => void;
}) {
  const names = Object.fromEntries(session.skills.map((s) => [s.skill_id, s.name]));
  return (
    <ol className="space-y-1">
      {progress.skills.map((p) => {
        const body = (
          <>
            <StateDot state={p.state} />
            <span className="min-w-0">
              <span className={"block " + (p.state === "active" ? "font-bold" : p.state === "pending" ? "text-graphite" : "")}>{names[p.skill_id]}</span>
              <span className="block text-[0.875rem] text-graphite">{caption(p, names)}</span>
            </span>
          </>
        );
        const canJump = onJump && p.state === "pending";
        return (
          <li key={p.skill_id} aria-current={p.state === "active" ? "step" : undefined}>
            {canJump ? (
              <button
                type="button"
                onClick={() => onJump(p.skill_id)}
                title={`Go to ${names[p.skill_id]}`}
                className="-mx-2 flex w-[calc(100%+1rem)] gap-3 rounded-field px-2 py-1.5 text-left hover:bg-soft"
              >
                {body}
              </button>
            ) : (
              <div className={"-mx-2 flex gap-3 rounded-field px-2 py-1.5 " + (p.state === "active" ? "bg-surface" : "")}>{body}</div>
            )}
            <Numbers
              entries={log.filter((e) => e.skill_id === p.skill_id)}
              open={p.state === "active"}
              openQid={openQid}
              onReview={onReview}
              onCurrent={onCurrent}
              onJump={canJump ? () => onJump(p.skill_id) : undefined}
            />
          </li>
        );
      })}
    </ol>
  );
}

function caption(p: SkillProgress, names: Record<string, string>) {
  switch (p.state) {
    case "not_covered":
      return "No questions yet; we use your own rating";
    case "skipped": {
      const pre = p.skip_reason?.split(":")[1] ?? "";
      if (p.skip_reason?.startsWith("inferred:")) return `Inferred from ${names[pre] ?? "a linked skill"}, not tested`;
      return `Skipped: ${names[pre] ?? "a basic skill"} first`;
    }
    case "done":
      return `Done · ${p.n_items} answered`;
    case "active":
      return p.n_items ? `Now · ${p.n_items} answered` : "Now";
    default:
      return p.n_items ? `${p.n_items} answered` : "Not started";
  }
}

function StateDot({ state }: { state: SkillProgress["state"] }) {
  const base = "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border text-[0.75rem] font-bold";
  if (state === "done") return <span aria-hidden className={`${base} border-ink bg-ink text-white`}>✓</span>;
  if (state === "active") return <span aria-hidden className={`${base} border-accent bg-accent text-white`}>•</span>;
  if (state === "skipped" || state === "not_covered") return <span aria-hidden className={`${base} border-dashed border-graphite text-graphite`}>–</span>;
  return <span aria-hidden className={`${base} border-rule bg-surface`} />;
}

function Numbers({
  entries,
  open,
  openQid,
  onReview,
  onCurrent,
  onJump,
}: {
  entries: { qid: string; skipped: boolean }[];
  open: boolean;
  openQid: string | null;
  onReview?: (qid: string) => void;
  onCurrent?: () => void;
  onJump?: () => void;
}) {
  if (!entries.length && !open) return null;
  const box = "grid size-7 place-items-center rounded-[5px] border text-[0.8125rem] font-bold tabular-nums";
  const nextNo = entries.length + 1;
  return (
    <div className="mt-1 mb-1 ml-9 flex flex-wrap gap-1.5">
      {entries.map((e, i) => (
        <button
          key={e.qid}
          type="button"
          disabled={!onReview}
          onClick={() => onReview?.(e.qid)}
          title={e.skipped ? `Question ${i + 1}: I don't know` : `Question ${i + 1}: answered`}
          className={`${box} ${e.skipped ? "border-graphite bg-surface text-graphite" : "border-ink bg-ink text-white"} enabled:hover:opacity-80 disabled:cursor-default`}
        >
          {i + 1}
        </button>
      ))}
      {open ? (
        <button
          type="button"
          disabled={!onCurrent && !!openQid}
          onClick={() => onCurrent?.()}
          title={`Question ${nextNo}: open`}
          className={`${box} border-2 border-accent bg-surface text-accent disabled:cursor-default`}
        >
          {nextNo}
        </button>
      ) : (
        onJump &&
        entries.length > 0 && (
          <button type="button" onClick={onJump} title={`Question ${nextNo}`} className={`${box} border-rule bg-surface text-graphite hover:border-ink`}>
            {nextNo}
          </button>
        )
      )}
    </div>
  );
}
