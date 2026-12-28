"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { newDraft, saveDraft } from "@/lib/onboarding/draft";
import type { AuthResponse } from "@/lib/api";
import { saveSession } from "@/lib/session";
import { AuthDivider, AuthDone } from "@/components/auth/auth-shell";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import { GitHubSignIn } from "@/components/auth/github-sign-in";
import { LoginLanding } from "@/components/login/login-landing";
import { SignupForm } from "./signup-form";

export function SignupScreen() {
  const router = useRouter();
  const [createdFor, setCreatedFor] = useState<string | null>(null);

  function onSignedUp(session: AuthResponse, name: string) {
    saveSession(session, true);
    saveDraft(session.student_id, newDraft(name));
    setCreatedFor(name);
    router.push("/onboarding");
  }

  return (
    <LoginLanding signup>
      {createdFor ? (
        <AuthDone
          headingId="signup-heading"
          title="Account created"
          message={`You're in, ${createdFor}. Opening your setup…`}
          onBack={() => setCreatedFor(null)}
          backLabel="Back to sign up"
        />
      ) : (
        <>
          <h1 id="signup-heading" className="text-display-sm">
            Create your account
          </h1>
          <p className="mt-2 text-graphite">Takes a minute. After this we&apos;ll set up your plan together.</p>
          <GoogleSignIn />
          <GitHubSignIn />
          <AuthDivider label="Sign up with email" />
          <SignupForm onSignedUp={onSignedUp} />
        </>
      )}
    </LoginLanding>
  );
}
