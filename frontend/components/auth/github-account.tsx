"use client";

import { useEffect, useState } from "react";
import { API_BASE, request } from "@/lib/api/http";
import { useAsync } from "@/lib/use-async";
import { pillOutline, studioCard } from "@/components/studio/styles";
import { ErrorNote } from "@/components/ui/states";
import { GitHubMark } from "./github-sign-in";
import { oauthErrorMessage } from "./oauth-errors";

export function GitHubAccount() {
  const status = useAsync(() => request<{ enabled: boolean; connected: boolean }>("/auth/github/link"), []);
  const [urlError, setUrlError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("github_error");
    if (!code) return;
    setUrlError(oauthErrorMessage(code));
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  if (status.error) {
    return (
      <section aria-labelledby="github-account-heading" className={studioCard + " p-5 sm:p-6"}>
        <h2 id="github-account-heading" className="text-headline">GitHub sign-in</h2>
        <div className="mt-3">
          <ErrorNote message="Couldn't check GitHub sign-in status." onRetry={status.retry} />
        </div>
      </section>
    );
  }
  if (!status.data?.enabled) return null;

  return (
    <section aria-labelledby="github-account-heading" className={studioCard + " p-5 sm:p-6"}>
      <h2 id="github-account-heading" className="text-headline">GitHub sign-in</h2>
      {urlError && (
        <div className="mt-3">
          <ErrorNote message={urlError} />
        </div>
      )}
      {status.data.connected ? (
        <p className="mt-2 text-graphite" role="status">GitHub is connected.</p>
      ) : (
        <>
          <p className="mt-2 text-graphite">To connect GitHub, sign in with the GitHub account whose primary verified email matches your Manabi account.</p>
          <a href={`${API_BASE}/auth/github/link/start`} className={pillOutline + " mt-4 min-h-12"}>
            <GitHubMark />
            Connect GitHub
          </a>
        </>
      )}
    </section>
  );
}
