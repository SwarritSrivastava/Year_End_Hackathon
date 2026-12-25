import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/logo-mark";
import type { DiagnosticProgress, DiagnosticSession } from "@/lib/api";
import { SectionList } from "./progress";

export function DiagnosticShell({
  session,
  progress,
  onExit,
  onSignOut,
  clock,
  onJump,
  log,
  openQid,
  onReview,
  onCurrent,
  children,
}: {
  session: DiagnosticSession | null;
  progress: DiagnosticProgress | null;
  onExit: () => void;
  onSignOut: () => void;
  clock?: ReactNode;
  onJump?: (skillId: string) => void;
  log?: { qid: string; skill_id: string; skipped: boolean }[];
  openQid?: string | null;
  onReview?: (qid: string) => void;
  onCurrent?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-rule bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          <Wordmark />
          <div className="flex items-center gap-4 text-[0.9375rem]">
            {progress && (
              <button type="button" onClick={onExit} className="font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
                Pause<span className="hidden sm:inline"> and exit</span>
              </button>
            )}
            <button type="button" onClick={onSignOut} className="font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
              Sign out
            </button>
          </div>
        </div>
      </header>

      {progress && session ? (
        <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-5 pb-16 sm:px-8 lg:grid-cols-[16rem_1fr] lg:gap-14 lg:pt-12">
          <div className="lg:hidden">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-field py-1 [&::-webkit-details-marker]:hidden">
                <span className="text-[0.9375rem] text-graphite">
                  Question <span className="font-bold text-ink">{Math.min(progress.answered + 1, progress.estimated_total)}</span> of about{" "}
                  {progress.estimated_total}
                </span>
                <span className="flex items-center gap-1 text-[0.9375rem] font-bold text-accent">
                  Sections
                  <svg aria-hidden viewBox="0 0 24 24" className="size-4 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </summary>
              <div className="mt-3 rounded-panel border border-rule bg-surface p-3">
                <SectionList session={session} progress={progress} onJump={onJump} log={log} openQid={openQid} onReview={onReview} onCurrent={onCurrent} />
              </div>
            </details>
            <ProgressBar progress={progress} />
            {clock}
          </div>

          <aside aria-label="Test progress" className="hidden lg:block">
            <p className="font-bold">Diagnostic test</p>
            <p className="mt-1 text-[0.9375rem] text-graphite">
              {progress.answered} of about {progress.estimated_total} answered
            </p>
            <ProgressBar progress={progress} />
            {clock}
            <div className="mt-6">
              <SectionList session={session} progress={progress} onJump={onJump} log={log} openQid={openQid} onReview={onReview} onCurrent={onCurrent} />
            </div>
          </aside>

          <main className="w-full min-w-0 max-w-[44rem]">{children}</main>
        </div>
      ) : (
        <main className="mx-auto w-full max-w-[48rem] px-4 pt-8 pb-16 sm:px-8 lg:pt-14">{children}</main>
      )}
    </div>
  );
}

function ProgressBar({ progress }: { progress: DiagnosticProgress }) {
  const share = progress.estimated_total ? progress.answered / progress.estimated_total : 0;
  return (
    <div
      className="mt-2 h-1.5 overflow-hidden rounded-full bg-rule"
      role="progressbar"
      aria-label="Questions answered"
      aria-valuemin={0}
      aria-valuemax={progress.estimated_total}
      aria-valuenow={progress.answered}
      aria-valuetext={`${progress.answered} of about ${progress.estimated_total} questions answered`}
    >
      <div className="h-full bg-accent transition-[width] duration-500" style={{ width: `${Math.min(100, share * 100)}%` }} />
    </div>
  );
}
