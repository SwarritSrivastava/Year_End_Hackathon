"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthResponse } from "@/lib/api";
import { saveSession } from "@/lib/session";
import { loadDraft, newDraft, saveDraft } from "@/lib/onboarding/draft";
import { AuthDone } from "@/components/auth/auth-shell";
import { LoginLanding } from "./login-landing";
import { DemoStudents } from "./demo-students";
import { LoginForm } from "./login-form";

export function LoginScreen() {
  const router = useRouter();
  const [signedInAs, setSignedInAs] = useState<string | null>(null);

  function onSignedIn(session: AuthResponse, email: string, remember: boolean) {
    saveSession(session, remember);
    if (session.name && !loadDraft(session.student_id)) saveDraft(session.student_id, newDraft(session.name));
    setSignedInAs(email);
    router.push("/dashboard");
  }

  return (
    <LoginLanding>
      {signedInAs ? (
        <AuthDone
          headingId="signin-heading"
          title="You're signed in"
          message={`Signed in as ${signedInAs}. Opening your plan…`}
          onBack={() => setSignedInAs(null)}
          backLabel="Back to sign in"
        />
      ) : (
        <>
          <h2 id="signin-heading" className="text-[1.75rem] leading-tight font-extrabold tracking-tight">
            Sign in
          </h2>
          <p className="mt-1.5 text-[0.9375rem] text-graphite">Your plan and progress are where you left them.</p>
          <DemoStudents onSignedIn={(s) => onSignedIn(s, s.name || "the sample student", false)} />
          <LoginForm onSignedIn={onSignedIn} />
        </>
      )}
    </LoginLanding>
  );
}
