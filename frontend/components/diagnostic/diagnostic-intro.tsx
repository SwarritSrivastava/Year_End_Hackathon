import type { DiagnosticProgress, DiagnosticSession } from "@/lib/api";

export function DiagnosticIntro({
  session,
  progress,
  onStart,
}: {
  session: DiagnosticSession;
  progress: DiagnosticProgress;
  onStart: () => void;
}) {
  const resuming = progress.answered > 0;
  const tested = session.skills.filter((s) => s.covered);
  const untested = session.skills.filter((s) => !s.covered);
  return (
    <section aria-labelledby="intro-heading">
      <h1 id="intro-heading" tabIndex={-1} className="text-[1.875rem] leading-tight font-extrabold tracking-tight focus:outline-none sm:text-[2.125rem]">
        {resuming ? "Pick up where you left off" : "A short test, so your plan starts at your level"}
      </h1>
      <p className="mt-2 max-w-[38rem] text-graphite">
        {resuming
          ? `You've answered ${progress.answered} so far. About ${progress.estimated_total - progress.answered} to go.`
          : `Up to ${progress.max_items} questions, ${Math.round(progress.budget_sec / 60)} minutes. Your answers decide where your plan starts.`}
      </p>

      <div className="mt-8 rounded-panel border border-rule bg-surface">
        <h2 className="border-b border-rule px-5 py-3 font-bold">The skills on the way to your goal</h2>
        <ol className="divide-y divide-rule">
          {tested.map((s, i) => (
            <li key={s.skill_id} className="flex items-baseline gap-4 px-5 py-3">
              <span className="w-5 shrink-0 text-graphite">{i + 1}</span>
              <span className="font-bold">{s.name}</span>
            </li>
          ))}
        </ol>
        {untested.length > 0 && (
          <p className="border-t border-rule px-5 py-3 text-[0.9375rem] text-graphite">
            Not in this test: {untested.map((s) => s.name).join(", ")}. We don&apos;t have checked questions for{" "}
            {untested.length > 1 ? "these" : "this"} yet, so your plan uses your own rating instead and checks it in week 1.
          </p>
        )}
      </div>

      <ul className="mt-8 space-y-3">
        <Rule title="It adapts to you.">Get one right and the next is a bit harder. Get one wrong and it gets easier.</Rule>
        <Rule title="Say how sure you are.">After each answer, tap Sure, Not sure or Guessing.</Rule>
        <Rule title="It's timed.">{`${Math.round(progress.budget_sec / 60)} minutes in all.`}</Rule>
        <Rule title="No marks.">It only decides where your plan starts.</Rule>
        <Rule title="Pause any time.">Come back later and continue from the same question.</Rule>
      </ul>

      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button
          type="button"
          onClick={onStart}
          className="h-12 rounded-field bg-accent px-6 font-bold text-white hover:bg-accent-strong"
        >
          {resuming ? `Continue with question ${progress.answered + 1}` : "Start the test"}
        </button>
        <p className="hidden text-[0.9375rem] text-graphite sm:block">
          Keyboard: <Kbd>1</Kbd>–<Kbd>4</Kbd> to choose, then <Kbd>S</Kbd> sure, <Kbd>N</Kbd> not sure or <Kbd>G</Kbd> guessing.
        </p>
      </div>
    </section>
  );
}

function Rule({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-accent" />
      <p>
        <span className="font-bold">{title}</span> <span className="text-graphite">{children}</span>
      </p>
    </li>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-rule bg-surface px-1.5 py-0.5 font-sans text-[0.8125rem] text-ink">{children}</kbd>;
}
