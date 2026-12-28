"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthResponse } from "@/lib/api";
import { request } from "@/lib/api/http";
import { saveSession } from "@/lib/session";
import { loadDraft, newDraft, saveDraft } from "@/lib/onboarding/draft";
import { AuthDivider, AuthDone } from "@/components/auth/auth-shell";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import { GitHubSignIn } from "@/components/auth/github-sign-in";
import { oauthErrorMessage } from "@/components/auth/oauth-errors";
import { ErrorNote, Loading } from "@/components/ui/states";
import { LoginLanding } from "./login-landing";
import { DemoStudents } from "./demo-students";
import { LoginForm } from "./login-form";

export function LoginScreen() {
  const router = useRouter();
  const [signedInAs, setSignedInAs] = useState<{ name: string; guidedPractice: boolean } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [restoringGitHub, setRestoringGitHub] = useState(false);
  const [restoreError, setRestoreError] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errorCode = params.get("oauth_error");
    if (errorCode) {
      setAuthError(oauthErrorMessage(errorCode));
      return;
    }
    if (params.get("oauth_complete") !== "github") return;
    let alive = true;
    setRestoringGitHub(true);
    setRestoreError(false);
    request<{ student_id: string; name?: string }>("/auth/me")
      .then((me) => {
        if (!alive) return;
        const session: AuthResponse = { token: "cookie", student_id: me.student_id, name: me.name };
        saveSession(session, true);
        if (me.name && !loadDraft(me.student_id)) saveDraft(me.student_id, newDraft(me.name));
        router.replace("/dashboard");
      })
      .catch(() => {
        if (!alive) return;
        setRestoreError(true);
      });
    return () => {
      alive = false;
    };
  }, [router, restoreAttempt]);

  function onSignedIn(session: AuthResponse, name: string, remember: boolean, sample = false, guidedPractice = false) {
    saveSession(session, remember);
    if (!sample && session.name && !loadDraft(session.student_id)) saveDraft(session.student_id, newDraft(session.name));
    setSignedInAs({ name, guidedPractice });
    router.push(guidedPractice ? "/dashboard/coaching" : "/dashboard");
  }

  return (
    <LoginLanding>
      {restoringGitHub ? (
        <div className="my-6">
          {restoreError ? (
            <>
              <ErrorNote message="We couldn't restore your GitHub session." onRetry={() => setRestoreAttempt((value) => value + 1)} />
              <button type="button" className="mt-4 font-bold text-accent underline" onClick={() => {
                window.history.replaceState(null, "", "/login");
                setRestoringGitHub(false);
              }}>Back to sign in</button>
            </>
          ) : <Loading label="Finishing GitHub sign-in…" />}
        </div>
      ) : signedInAs ? (
        <AuthDone
          headingId="signin-heading"
          title="You're signed in"
          message={`Signed in as ${signedInAs.name}. Opening ${signedInAs.guidedPractice ? "guided practice" : "your plan"}…`}
          onBack={() => setSignedInAs(null)}
          backLabel="Back to sign in"
        />
      ) : (
        <>
          <h1 id="signin-heading" className="text-display-sm">
            Sign in
          </h1>
          <p className="mt-1.5 text-[0.9375rem] text-graphite">Your plan and progress are where you left them.</p>
          {authError && (
            <div className="mt-4">
              <ErrorNote message={authError} />
            </div>
          )}
          <DemoStudents onSignedIn={(s, guidedPractice) => onSignedIn(s, s.name || "the sample student", false, true, guidedPractice)} />
          <GoogleSignIn />
          <GitHubSignIn />
          <AuthDivider label="Sign in with email" />
          <LoginForm onSignedIn={onSignedIn} />
        </>
      )}
    </LoginLanding>
  );
}
