"use client";

import { useState } from "react";
import { adminApi, ApiError } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { Wordmark } from "@/components/brand/logo-mark";
import { ErrorNote } from "@/components/ui/states";
import { OverviewTab } from "./overview-tab";
import { StudentsTab } from "./students-tab";
import { SkillsTab } from "./skills-tab";
import { ActivityTab } from "./activity-tab";
import { LessonDubTab } from "./lesson-dub-tab";
import { btnPrimary, inputCls } from "./ui";

const ADMINER_URL = process.env.NEXT_PUBLIC_ADMINER_URL ?? "http://localhost:8080";

export type AdminTab = "overview" | "students" | "skills" | "activity" | "database" | "recordings";
const I = (d: string) =>
  function Icon() {
    return (
      <svg aria-hidden viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    );
  };
const TABS: [AdminTab, string, string, () => React.ReactElement][] = [
  ["overview", "Overview", "Changes you save here update the students' plans right away.", I("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z")],
  ["students", "Students", "Open a student to see and edit their profile, scores and plan.", I("M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6")],
  ["skills", "Skills", "The skills in the app, with their lessons and questions.", I("M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01")],
  ["activity", "Activity log", "All changes by students and admins.", I("M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01")],
  ["recordings", "Recordings", "Review and publish localized micro-lessons.", I("M3 9h4l5-5v16l-5-5H3zM16 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12")],
  ["database", "Database", "The local database, for looking at raw tables.", I("M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3")],
];

export function AdminScreen() {
  const [attempt, setAttempt] = useState(0);
  const me = useAsync(async () => {
    try {
      return await adminApi.me();
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return { ok: false, status: e.status };
      throw e;
    }
  }, [attempt]);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [focusStudent, setFocusStudent] = useState<string | null>(null);

  const go = (t: AdminTab) => setTab(t);
  const openStudent = (id: string) => {
    setFocusStudent(id);
    setTab("students");
  };
  const openTarget = (t: string) => (/^[0-9a-f-]{36}$/.test(t) ? openStudent(t) : setTab("skills"));
  const signedIn = me.data?.ok === true;

  const current = TABS.find((t) => t[0] === tab)!;
  const email = me.data && "email" in me.data ? String(me.data.email) : "";
  const signOut = async () => {
    await adminApi.logout().catch(() => {});
    setAttempt((a) => a + 1);
  };

  if (!signedIn) {
    return (
      <div className="min-h-dvh bg-chalk px-4 py-10">
        <div className="mx-auto max-w-md">
          <Wordmark />
          <div className="mt-8">
            {me.loading && !me.data && <p className="text-graphite">Checking your access…</p>}
            {me.error && <ErrorNote message={me.error} onRetry={me.retry} />}
            {me.data && !me.data.ok && <AdminSignIn forbidden={"status" in me.data && me.data.status === 403} onDone={() => setAttempt((a) => a + 1)} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-chalk lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="bg-[#1c1c1c] text-white lg:sticky lg:top-0 lg:h-dvh">
        <div className="flex h-full flex-col px-3 py-4 lg:py-5">
          <div className="flex items-center gap-2 px-2">
            <span className="whitespace-nowrap">
              <Wordmark tone="dark" />
            </span>
          </div>
          <nav aria-label="Admin sections" className="no-scrollbar mt-4 flex gap-1 overflow-x-auto lg:mt-7 lg:block lg:space-y-1">
            {TABS.map(([id, label, , Icon]) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
                className={
                  "relative flex h-10 shrink-0 items-center gap-3 rounded-field px-3 text-[0.9375rem] font-bold whitespace-nowrap lg:w-full " +
                  (tab === id ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5 hover:text-white")
                }
              >
                {tab === id && <span aria-hidden className="absolute top-1.5 bottom-1.5 -left-3 hidden w-[3px] rounded-r bg-accent lg:block" />}
                <span className={tab === id ? "text-[#ff8a80]" : ""}>
                  <Icon />
                </span>
                {label}
              </button>
            ))}
          </nav>
          <div className="mt-auto hidden border-t border-white/15 px-2 pt-4 lg:block">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-field bg-white/10 font-bold">A</span>
              <span className="min-w-0 text-[0.8125rem] leading-snug">
                <b className="block text-[0.9375rem]">Admin</b>
                <span className="block truncate text-white/60">{email || "Signed in"}</span>
              </span>
            </div>
            <div className="mt-3 flex gap-3 text-[0.8125rem]">
              <a href="/login" target="_blank" rel="noreferrer" className="font-bold text-white/80 underline underline-offset-4 hover:text-white">
                Student app
              </a>
              <button type="button" onClick={() => void signOut()} className="font-bold text-white/80 underline underline-offset-4 hover:text-white">
                Sign out
              </button>
            </div>
          </div>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-[72rem]">
          <h1 className="text-[1.625rem] leading-tight font-extrabold tracking-tight">{current[1]}</h1>
          <p className="mt-1 text-graphite">{current[2]}</p>
          <div className="mt-6 border-t border-line" />
          <div className="mt-6" role="region" aria-label={current[1]}>
            {tab === "overview" && <OverviewTab go={go} openTarget={openTarget} onSignedOut={() => setAttempt((a) => a + 1)} />}
            {tab === "students" && <StudentsTab focus={focusStudent} />}
            {tab === "skills" && <SkillsTab />}
            {tab === "activity" && <ActivityTab openTarget={openTarget} />}
            {tab === "recordings" && <LessonDubTab />}
            {tab === "database" && (
              <div className="max-w-2xl rounded-panel border border-line bg-surface p-6">
                <h2 className="text-lg font-extrabold">Adminer</h2>
                <p className="mt-2 text-[0.9375rem]">
                  System <b>PostgreSQL</b> · server <code className="font-bold">postgres</code> · user <code className="font-bold">buddy</code> · password{" "}
                  <code className="font-bold">buddy_local_only</code> · database <code className="font-bold">buddy</code>
                </p>
                <a href={ADMINER_URL} target="_blank" rel="noreferrer" className={btnPrimary + " mt-4"}>
                  Open Adminer
                </a>
                <p className="mt-3 text-[0.9375rem] text-graphite">
                  Edits made directly in Adminer don&apos;t update plans. Use Students for that. Every change made here is saved in the{" "}
                  <code>admin_audit</code> table.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function AdminSignIn({ forbidden, onDone }: { forbidden: boolean; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="rounded-panel border border-line bg-surface p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await adminApi.login(email, password);
          onDone();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Sign-in failed.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1 className="text-2xl font-extrabold">Admin sign-in</h1>
      <p className="mt-1 text-graphite">
        {forbidden ? "This account is not an admin. Sign in with the admin account." : "Separate from the student app, so a student can stay signed in in another tab."}
      </p>
      <p className="mt-3 rounded-field bg-chalk px-3 py-2 text-[0.9375rem]">
        The admin account is created from <code className="font-bold">ADMIN_EMAIL</code> and <code className="font-bold">ADMIN_PASSWORD</code> in .env.
      </p>
      <label htmlFor="ae" className="mt-4 block font-bold">
        Email
      </label>
      <input id="ae" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls + " mt-1"} autoComplete="username" />
      <label htmlFor="ap" className="mt-3 block font-bold">
        Password
      </label>
      <input id="ap" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls + " mt-1"} autoComplete="current-password" />
      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
      <button type="submit" disabled={busy} className={btnPrimary + " mt-5"}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
