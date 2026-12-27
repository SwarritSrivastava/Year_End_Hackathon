"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { adminApi, ApiError } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { PageHeader } from "@/components/dashboard/page-bits";
import { StudioAuthLayout } from "@/components/studio/auth-layout";
import { StudioHeader } from "@/components/studio/header";
import { StudioNavigation } from "@/components/studio/navigation";
import { pillOutline } from "@/components/studio/styles";
import { ErrorNote, Loading } from "@/components/ui/states";
import { TextField } from "@/components/ui/text-field";
import { BookSymbol, DatabaseSymbol, GridSymbol, HistorySymbol, PeopleSymbol, VolumeSymbol } from "@/components/ui/symbols";
import { OverviewTab } from "./overview-tab";
import { StudentsTab } from "./students-tab";
import { SkillsTab } from "./skills-tab";
import { ActivityTab } from "./activity-tab";
import { LessonDubTab } from "./lesson-dub-tab";
import { btnPrimary } from "./ui";

const ADMINER_URL = process.env.NEXT_PUBLIC_ADMINER_URL ?? "http://localhost:8080";

const TABS = [
  { id: "overview", label: "Overview", description: "Changes you save here update the students' plans right away.", Icon: GridSymbol },
  { id: "students", label: "Students", description: "Open a student to see and edit their profile, scores and plan.", Icon: PeopleSymbol },
  { id: "skills", label: "Skills", description: "The skills in the app, with their lessons and questions.", Icon: BookSymbol },
  { id: "activity", label: "Activity log", mobileLabel: "Activity", description: "All changes by students and admins.", Icon: HistorySymbol },
  { id: "recordings", label: "Recordings", mobileLabel: "Audio", description: "Review and publish localized micro-lessons.", Icon: VolumeSymbol },
  { id: "database", label: "Database", mobileLabel: "Data", description: "The local database, for looking at raw tables.", Icon: DatabaseSymbol },
] as const;

export type AdminTab = (typeof TABS)[number]["id"];

const adminIntro = {
  label: "Manabi · Admin",
  title: "Manage the Manabi learning workspace.",
  description: "Review student progress, maintain study content, and check the services that power Manabi.",
};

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
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!headingRef.current) return;
    window.scrollTo({ top: 0 });
    headingRef.current.focus({ preventScroll: true });
  }, [tab]);

  const go = (t: AdminTab) => setTab(t);
  const openStudent = (id: string) => {
    setFocusStudent(id);
    setTab("students");
  };
  const openTarget = (t: string) => (/^[0-9a-f-]{36}$/.test(t) ? openStudent(t) : setTab("skills"));
  const signedIn = me.data?.ok === true;

  const current = TABS.find(({ id }) => id === tab) ?? TABS[0];
  const email = me.data && "email" in me.data ? String(me.data.email) : "";
  const signOut = async () => {
    await adminApi.logout().catch(() => {});
    setAttempt((a) => a + 1);
  };

  if (!signedIn) {
    return (
      <StudioAuthLayout intro={adminIntro} action={<Link href="/login" className={pillOutline}>Student app</Link>}>
        {me.loading && !me.data && <Loading label="Checking your access…" />}
        {me.error && <ErrorNote message={me.error} onRetry={me.retry} />}
        {me.data && !me.data.ok && <AdminSignIn forbidden={"status" in me.data && me.data.status === 403} onDone={() => setAttempt((a) => a + 1)} />}
      </StudioAuthLayout>
    );
  }

  return (
    <div className="min-h-dvh lg:flex">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-field focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <StudioNavigation
        label="Admin sections"
        items={TABS.map((section) => ({ ...section, active: tab === section.id, onSelect: () => go(section.id) }))}
        showLabels
        footer={<button type="button" onClick={() => void signOut()} className="min-h-11 rounded-full px-2 text-label-sm hover:bg-panel-hover">Sign out</button>}
      />
      <div className="min-w-0 flex-1">
        <StudioHeader className="sticky top-0 z-20 lg:hidden">
          <button type="button" onClick={() => void signOut()} className={pillOutline}>Sign out</button>
        </StudioHeader>
        <main id="admin-main" className="mx-auto w-full max-w-[76rem] px-4 pt-6 pb-24 sm:px-8 lg:pt-8 lg:pb-16">
          <p className="mb-1 text-label break-words text-graphite">Admin{email && ` · ${email}`}</p>
          <PageHeader
            title={current.label}
            subtitle={current.description}
            headingRef={headingRef}
            action={<Link href="/login" target="_blank" rel="noreferrer" className={pillOutline}>Student app</Link>}
          />
          <div className="mt-6" role="region" aria-label={current.label}>
            {tab === "overview" && <OverviewTab go={go} openTarget={openTarget} onSignedOut={() => setAttempt((a) => a + 1)} />}
            {tab === "students" && <StudentsTab focus={focusStudent} />}
            {tab === "skills" && <SkillsTab />}
            {tab === "activity" && <ActivityTab openTarget={openTarget} />}
            {tab === "recordings" && <LessonDubTab />}
            {tab === "database" && (
              <div className="max-w-2xl rounded-card border border-line bg-surface p-5 sm:p-6">
                <h2 className="text-headline">Adminer</h2>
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
        </main>
      </div>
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
      className="space-y-4"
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
      <PageHeader title="Admin sign-in" subtitle={
        forbidden ? "This account is not an admin. Sign in with the admin account." : "The student app can stay signed in in another tab."
      } />
      <p className="rounded-field bg-panel px-4 py-3 text-body-sm">
        The admin account is created from <code className="font-bold">ADMIN_EMAIL</code> and <code className="font-bold">ADMIN_PASSWORD</code> in .env.
      </p>
      <TextField label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
      <TextField label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      {error && <ErrorNote message={error} />}
      <button type="submit" disabled={busy} className={btnPrimary + " w-full"}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
