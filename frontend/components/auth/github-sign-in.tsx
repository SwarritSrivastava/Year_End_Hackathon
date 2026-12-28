"use client";

import { API_BASE, request } from "@/lib/api/http";
import { useAsync } from "@/lib/use-async";
import { pillOutline, signInButtonWidth } from "@/components/studio/styles";
import { ErrorNote } from "@/components/ui/states";

export function GitHubMark({ className = "size-[1.125rem]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className={className}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 2.18-.01 2.49 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export function GitHubSignIn() {
  const status = useAsync(() => request<{ enabled: boolean }>("/auth/github/status"), []);
  if (status.error) return <div className="mt-3"><ErrorNote message="Couldn't check GitHub sign-in." onRetry={status.retry} /></div>;
  if (!status.data?.enabled) return null;

  return (
    <div className={signInButtonWidth + " mt-3"}>
      <a href={`${API_BASE}/auth/github`} className={pillOutline + " min-h-10! w-full"}>
        <GitHubMark />
        Continue with GitHub
      </a>
    </div>
  );
}
