"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { newDraft, saveDraft } from "@/lib/onboarding/draft";
import type { AuthResponse } from "@/lib/api";
import { saveSession } from "@/lib/session";
import { AuthDone } from "@/components/auth/auth-shell";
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
          <h2 id="signup-heading" className="text-[1.75rem] leading-tight font-extrabold tracking-tight">
            Create your account
          </h2>
          <p className="mt-2 text-graphite">Takes a minute. After this we&apos;ll set up your plan together.</p>
          <SignupForm onSignedUp={onSignedUp} />
        </>
      )}
    </LoginLanding>
  );
}
