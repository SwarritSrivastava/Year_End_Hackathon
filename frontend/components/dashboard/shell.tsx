"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, dashboardApi, type PlanHead } from "@/lib/api";
import { clearSession, getSession } from "@/lib/session";
import { useAsync } from "@/lib/use-async";
import { Wordmark } from "@/components/brand/logo-mark";
import { ErrorNote } from "@/components/ui/states";
import { ChatIcon, CloseIcon, GoalIcon, PlanIcon, PlugIcon, ProgressIcon, TodayIcon } from "@/components/ui/icons";
import { DashboardProvider, useDashboard } from "./context";
import { BuddyPanel } from "./buddy-panel";
import { pct, triggerLabel } from "./format";

const NAV = [
  { href: "/dashboard/today", label: "Today", Icon: TodayIcon, also: ["/dashboard/practice", "/dashboard/coaching"] },
  { href: "/dashboard/plan", label: "Plan", Icon: PlanIcon, also: [] as string[] },
  { href: "/dashboard/progress", label: "Progress", Icon: ProgressIcon, also: [] as string[] },
  { href: "/dashboard/goal", label: "Goal", Icon: GoalIcon, also: [] as string[] },
  { href: "/dashboard/integrations", label: "Integrations", Icon: PlugIcon, also: [] as string[] },
];

const HINTS: [string, string][] = [
  ["/dashboard/practice", "Stuck? Ask for a hint, or \u201cexplain option C\u201d"],
  ["/dashboard/today", "Ask about today or change it, like \u201cI have only 30 minutes today\u201d"],
  ["/dashboard/plan", "Ask about your plan or change it, like \u201cI have exams next week\u201d"],
  ["/dashboard/progress", "Ask about your progress, like \u201cWhich skill should I work on first?\u201d"],
  ["/dashboard/goal", "Ask about your goal, like \u201cWhich skill matters most?\u201d"],
  ["/dashboard/integrations", "Ask which Sarvam features are switched off"],
];

const isActive = (pathname: string, n: (typeof NAV)[number]) => [n.href, ...n.also].some((h) => pathname.startsWith(h));

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [studentId, setStudentId] = useState<string | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s) router.replace("/login");
    else setStudentId(s.student_id);
  }, [router]);

  const overview = useAsync(async () => {
    if (!studentId) return null;
    try {
      return await dashboardApi.getOverview(studentId);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        router.replace("/onboarding");
        return null;
      }
      if (e instanceof ApiError && e.status === 401) {
        clearSession();
        router.replace("/login");
        return null;
      }
      throw e;
    }
  }, [studentId]);

  if (overview.error) {
    return (
      <Frame>
        <div className="mx-auto max-w-xl px-5 py-16">
          <h1 className="text-2xl font-extrabold">Your plan didn&apos;t load</h1>
          <div className="mt-4">
            <ErrorNote message={overview.error} onRetry={overview.retry} />
          </div>
        </div>
      </Frame>
    );
  }
  if (!studentId || !overview.data) {
    return (
      <Frame>
        <div role="status" className="flex min-h-dvh items-center justify-center gap-3 text-graphite">
          <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-rule border-t-accent" />
          Opening your plan…
        </div>
      </Frame>
    );
  }
  return (
    <DashboardProvider studentId={studentId} initial={overview.data} reload={overview.retry}>
      <Layout>{children}</Layout>
    </DashboardProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-chalk">{children}</div>;
}

const EXTERNAL = /^admin_/;

function usePlanWatcher(onExternal: (h: PlanHead) => void) {
  const { studentId, data, reload } = useDashboard();
  const version = data.plan.version;
  const cb = useRef({ reload, onExternal });
  const seen = useRef(0);
  useEffect(() => {
    cb.current = { reload, onExternal };
  });
  useEffect(() => {
    let alive = true;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const h = await dashboardApi.getPlanHead(studentId);
        if (alive && h.version !== null && h.version > Math.max(version, seen.current)) {
          seen.current = h.version;
          if (h.trigger && EXTERNAL.test(h.trigger)) cb.current.onExternal(h);
          cb.current.reload();
        }
      } catch {
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [studentId, version]);
}

function UpdatedNote({ head, onClose }: { head: PlanHead; onClose: () => void }) {
  return (
    <div role="status" className="mb-6 flex items-start justify-between gap-3 rounded-panel border border-line border-l-[3px] border-l-accent bg-surface px-4 py-3">
      <div className="min-w-0">
        <p className="font-extrabold">Your plan was just updated: {triggerLabel(head.trigger ?? "")}.</p>
        {head.reasons && head.reasons.length > 0 && (
          <ul className="mt-1 list-disc pl-5 text-[0.9375rem]">
            {head.reasons.slice(0, 3).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}
        <Link href="/dashboard/plan?view=changes" className="mt-1 inline-block font-bold text-accent">
          See what changed
        </Link>
      </div>
      <button type="button" onClick={onClose} className="flex size-9 shrink-0 items-center justify-center rounded-field hover:bg-surface">
        <CloseIcon className="size-5" />
        <span className="sr-only">Dismiss</span>
      </button>
    </div>
  );
}

function Ring({ value, size = 44 }: { value: number; size?: number }) {
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f3d4d4" strokeWidth="4" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${c * value} ${c}`} />
      </svg>
      <span className="absolute text-[0.75rem] font-extrabold">{Math.round(value * 100)}%</span>
    </span>
  );
}

function Layout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data, openChat, chatOpen } = useDashboard();
  const [external, setExternal] = useState<PlanHead | null>(null);
  const [epoch, setEpoch] = useState(0);
  usePlanWatcher((h) => {
    setExternal(h);
    setEpoch((e) => e + 1);
  });
  const [ask, setAsk] = useState("");
  const hint = HINTS.find(([h]) => pathname.startsWith(h))?.[1] ?? "Ask Manabi anything about your plan";

  const o = data.overview;

  return (
    <div className="min-h-dvh bg-chalk lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-field focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>

      <aside className="hidden border-r border-line bg-surface lg:block">
        <div className="sticky top-0 flex h-dvh flex-col px-3 py-5">
          <Link href="/dashboard/today" className="px-2">
            <Wordmark />
          </Link>
          <nav aria-label="Main" className="mt-7">
            <ul className="space-y-1">
              {NAV.map((n) => {
                const active = isActive(pathname, n);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className={
                        "relative flex h-10 items-center gap-3 rounded-field px-3 text-[0.9375rem] font-bold " +
                        (active ? "bg-soft text-ink" : "text-ink/80 hover:bg-chalk hover:text-ink")
                      }
                    >
                      {active && <span aria-hidden className="absolute top-1.5 bottom-1.5 -left-3 w-[3px] rounded-r bg-accent" />}
                      <n.Icon className={"size-[18px] " + (active ? "text-accent" : "")} />
                      {n.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <Link href="/dashboard/progress" className="mt-auto flex items-center gap-3 rounded-field border-t border-line px-2 pt-4 hover:opacity-90">
            <Ring value={data.plan.plan.readiness} />
            <span className="min-w-0 text-[0.8125rem] leading-snug">
              <span className="block truncate text-[0.9375rem] font-bold">{o.name}</span>
              <span className="block truncate text-graphite">{o.goal_name}</span>
              <span className="block text-graphite">Ready for this goal</span>
            </span>
          </Link>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
          <Link href="/dashboard/today">
            <Wordmark />
          </Link>
          <Link href="/dashboard/progress" aria-label={`Ready for this goal: ${pct(data.plan.plan.readiness)}`}>
            <Ring value={data.plan.plan.readiness} size={36} />
          </Link>
        </header>

        <main id="main" className="mx-auto w-full max-w-[68rem] px-4 pt-6 pb-44 sm:px-6 lg:px-10 lg:pt-9 lg:pb-32">
          {external && <UpdatedNote head={external} onClose={() => setExternal(null)} />}
          <div key={epoch}>{children}</div>
        </main>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          openChat(ask.trim() || undefined, !!ask.trim());
          setAsk("");
        }}
        className={
          "fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-1/2 z-30 flex w-[min(44rem,calc(100vw-1.5rem))] -translate-x-1/2 items-center gap-2 rounded-panel border border-line bg-surface p-1.5 pl-2 shadow-[0_6px_24px_rgba(0,0,0,0.08)] transition-opacity lg:bottom-6 lg:left-[calc(15.5rem+(100vw-15.5rem)/2)] " +
          (chatOpen ? "pointer-events-none opacity-0" : "")
        }
      >
        <button
          type="button"
          onClick={() => openChat()}
          aria-controls="buddy-panel"
          aria-expanded={chatOpen}
          className="flex size-9 shrink-0 items-center justify-center rounded-field bg-accent text-white hover:bg-accent-strong"
        >
          <ChatIcon className="size-[18px]" />
          <span className="sr-only">Open Ask Manabi</span>
        </button>
        <label htmlFor="ask-bar" className="sr-only">
          Ask Manabi
        </label>
        <input
          id="ask-bar"
          value={ask}
          onChange={(e) => setAsk(e.target.value)}
          onFocus={() => !ask && openChat()}
          aria-controls="buddy-panel"
          placeholder={hint}
          autoComplete="off"
          className="h-9 min-w-0 flex-1 bg-transparent px-1 text-[0.9375rem] placeholder:text-graphite focus:outline-none"
        />
      </form>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.map((n) => {
          const active = isActive(pathname, n);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={"flex h-16 flex-col items-center justify-center gap-1 text-[0.75rem] font-bold " + (active ? "text-accent" : "text-graphite")}
            >
              <n.Icon className="size-5" />
              {n.label}
            </Link>
          );
        })}
      </nav>

      <BuddyPanel />
    </div>
  );
}
