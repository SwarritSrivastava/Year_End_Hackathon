"use client";

import { useRouter } from "next/navigation";
import type { AuthResponse } from "@/lib/api";
import { post } from "@/lib/api/http";
import { loadDraft, newDraft, saveDraft } from "@/lib/onboarding/draft";
import { saveSession } from "@/lib/session";
import { GoogleButton, type GoogleCredential } from "./google-button";

export function GoogleSignIn({ dividerLabel }: { dividerLabel?: string }) {
  const router = useRouter();

  async function signIn(credential: GoogleCredential) {
    const session = await post<AuthResponse>("/auth/google", credential);
    saveSession(session, true);
    if (session.name && !loadDraft(session.student_id)) saveDraft(session.student_id, newDraft(session.name));
    router.replace("/dashboard");
  }

  return <GoogleButton fullWidth dividerLabel={dividerLabel} onCredential={signIn} />;
}
