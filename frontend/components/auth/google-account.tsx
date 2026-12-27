"use client";

import { useState } from "react";
import { post, request } from "@/lib/api/http";
import { useAsync } from "@/lib/use-async";
import { ErrorNote } from "@/components/ui/states";
import { GoogleButton, type GoogleCredential } from "./google-button";

export function GoogleAccount() {
  const status = useAsync(() => request<{ enabled: boolean; connected: boolean }>("/auth/google/link"), []);
  const [linked, setLinked] = useState(false);

  if (status.error) {
    return (
      <section aria-labelledby="google-account-heading" className="mt-6 rounded-panel border border-line bg-surface p-5 sm:p-6">
        <h2 id="google-account-heading" className="text-lg font-extrabold">Google sign-in</h2>
        <div className="mt-3">
          <ErrorNote message="Couldn't check Google sign-in status." onRetry={status.retry} />
        </div>
      </section>
    );
  }
  if (!status.data?.enabled) return null;
  const connected = status.data.connected || linked;

  async function connect(credential: GoogleCredential) {
    await post("/auth/google/link", credential);
    setLinked(true);
  }

  return (
    <section aria-labelledby="google-account-heading" className="mt-6 rounded-panel border border-line bg-surface p-5 sm:p-6">
      <h2 id="google-account-heading" className="text-lg font-extrabold">Google sign-in</h2>
      {connected ? (
        <p className="mt-2 text-graphite" role="status">Google is connected.</p>
      ) : (
        <>
          <p className="mt-2 text-graphite">To connect Google, choose the Google account with the same email as your Manabi account.</p>
          <GoogleButton linking onCredential={connect} />
        </>
      )}
    </section>
  );
}
