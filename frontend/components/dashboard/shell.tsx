"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, dashboardApi, type PlanHead } from "@/lib/api";
import { clearSession, getSession } from "@/lib/session";
import { useAsync } from "@/lib/use-async";
import { StudioMark, StudioWordmark } from "@/components/studio/brand";
import { ErrorNote } from "@/components/ui/states";
import { CalendarSymbol, CloseSymbol, FactCheckSymbol, FlagSymbol, ForumSymbol, GridSymbol, HomeSymbol } from "@/components/ui/symbols";
import { DashboardProvider, useDashboard } from "./context";
import { BuddyPanel } from "./buddy-panel";
import { pct, triggerLabel } from "./format";

const NAV = [
  { href: "/dashboard/today", label: "Today", Icon: HomeSymbol, also: ["/dashboard/practice", "/dashboard/lesson"] },
  { href: "/dashboard/plan", label: "Plan", Icon: CalendarSymbol, also: [] as string[] },
  { href: "/dashboard/progress", label: "Progress", Icon: FactCheckSymbol, also: [] as string[] },
  { href: "/dashboard/goal", label: "Goal", Icon: FlagSymbol, also: [] as string[] },
  { href: "/dashboard/integrations", label: "Integrations", Icon: GridSymbol, also: [] as string[] },
];

const STUDIO = ["/dashboard/today", "/dashboard/plan"];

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
  return <div className="studio studio-page min-h-dvh">{children}</div>;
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
    <div role="status" className="flex items-start justify-between gap-3 rounded-panel border border-line bg-surface px-4 py-3">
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
        <CloseSymbol />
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
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-panel-hover)" strokeWidth="4" />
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
  const studio = STUDIO.some((h) => pathname.startsWith(h));

  return (
    <div className="studio-page min-h-dvh overflow-x-clip bg-chalk lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-field focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>

      <aside aria-label="Primary navigation" className="studio sticky top-0 z-10 hidden h-dvh w-[76px] shrink-0 flex-col items-center justify-between overflow-y-auto border-r border-line bg-panel py-6 lg:flex">
        <div className="flex flex-col items-center gap-6">
          <Link href="/dashboard/today" aria-label="Manabi home" className="rounded-field">
            <StudioMark className="size-11" />
          </Link>
          <nav aria-label="Main">
            <ul className="flex flex-col items-center gap-2">
              {NAV.map((n) => {
                const active = isActive(pathname, n);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      title={n.label}
                      aria-label={n.label}
                      aria-current={active ? "page" : undefined}
                      className={
                        "flex size-11 items-center justify-center rounded-full " +
                        (active ? "bg-ink text-white" : "border border-line bg-surface text-ink hover:bg-panel-hover")
                      }
                    >
                      <n.Icon />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
        <button
          type="button"
          data-ask
          title="Ask Manabi"
          aria-label="Ask Manabi"
          aria-controls="buddy-panel"
          aria-expanded={chatOpen}
          onClick={() => openChat()}
          className={"mt-6 size-11 shrink-0 items-center justify-center rounded-full bg-sage text-ink hover:bg-sage-container " + (chatOpen ? "hidden" : "flex")}
        >
          <ForumSymbol />
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="studio sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-panel px-4 lg:hidden">
          <Link href="/dashboard/today" aria-label="Manabi home">
            <StudioWordmark />
          </Link>
          <Link href="/dashboard/progress" aria-label={`Ready for this goal: ${pct(data.plan.plan.readiness)}`}>
            <Ring value={data.plan.plan.readiness} size={40} />
          </Link>
        </header>

        <main id="main" className={studio ? "studio lg:min-h-dvh" : "mx-auto w-full max-w-[68rem] px-4 pt-6 pb-44 sm:px-6 lg:px-10 lg:pt-9 lg:pb-16"}>
          {external && (
            <div className={studio ? "px-4 pt-6 sm:px-8 lg:pt-8" : "mb-6"}>
              <UpdatedNote head={external} onClose={() => setExternal(null)} />
            </div>
          )}
          <div key={epoch}>{children}</div>
        </main>
      </div>

      <BuddyPanel />

      <button
        type="button"
        data-ask
        aria-controls="buddy-panel"
        aria-expanded={chatOpen}
        onClick={() => openChat()}
        className={
          "studio fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 min-h-12 items-center gap-2 rounded-full border border-rule bg-sage px-4 text-label shadow-[0_4px_16px_rgba(24,24,27,0.16)] lg:hidden " +
          (chatOpen ? "hidden" : "flex")
        }
      >
        <ForumSymbol />
        Ask Manabi
      </button>

      <nav aria-label="Main" className="studio fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.map((n) => {
          const active = isActive(pathname, n);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={"flex h-16 min-w-0 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-semibold " + (active ? "text-ink" : "text-graphite")}
            >
              <span className={"flex h-8 w-12 items-center justify-center rounded-full " + (active ? "bg-ink text-white" : "")}>
                <n.Icon />
              </span>
              {n.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
