"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/api/http";
import { useAsync } from "@/lib/use-async";
import { signInButtonWidth } from "@/components/studio/styles";
import { ErrorNote } from "@/components/ui/states";

type Challenge = { enabled: false } | { enabled: true; client_id: string; nonce: string };
export type GoogleCredential = { credential: string; nonce: string };

type GoogleSignIn = {
  initialize(options: {
    client_id: string;
    nonce: string;
    ux_mode: "popup";
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(element: HTMLElement, options: {
    theme: "outline";
    shape: "pill" | "rectangular";
    size: "large";
    text: "continue_with";
    logo_alignment?: "left" | "center";
    width?: string;
  }): void;
};

export function GoogleButton({
  linking = false,
  fullWidth = false,
  dividerLabel,
  onCredential,
}: {
  linking?: boolean;
  fullWidth?: boolean;
  dividerLabel?: string;
  onCredential: (value: GoogleCredential) => Promise<void>;
}) {
  const challenge = useAsync(
    () => post<Challenge>(linking ? "/auth/google/link/challenge" : "/auth/google/challenge", {}),
    [linking],
  );
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLDivElement>(null);
  const submit = useRef(onCredential);
  const [scriptReady, setScriptReady] = useState(false);
  const [scriptError, setScriptError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { submit.current = onCredential; }, [onCredential]);

  useEffect(() => {
    const wrapper = container.current;
    const target = button.current;
    const configuration = challenge.data;
    if (!scriptReady || challenge.loading || !wrapper || !target || !configuration?.enabled) return;
    const frame = window as Window & { google?: { accounts: { id: GoogleSignIn } } };
    const google = frame.google?.accounts.id;
    if (!google) {
      setScriptError(true);
      return;
    }

    let active = true;
    let submitted = false;
    google.initialize({
      client_id: configuration.client_id,
      nonce: configuration.nonce,
      ux_mode: "popup",
      callback: ({ credential }) => {
        if (!active || submitted) return;
        submitted = true;
        setBusy(true);
        submit.current({ credential, nonce: configuration.nonce }).catch((failure: unknown) => {
          if (!active) return;
          setBusy(false);
          setError(failure instanceof Error ? failure.message : "Google sign-in failed. Try again.");
        });
      },
    });
    let renderedWidth: number | undefined;
    const render = () => {
      const width = fullWidth ? wrapper.clientWidth : undefined;
      if (fullWidth && (!width || width === renderedWidth)) return;
      renderedWidth = width;
      target.replaceChildren();
      google.renderButton(target, {
        theme: "outline",
        shape: "pill",
        size: "large",
        text: "continue_with",
        ...(width ? { logo_alignment: "center", width: String(width) } : {}),
      });
    };
    render();
    const observer = fullWidth ? new ResizeObserver(render) : undefined;
    observer?.observe(wrapper);
    return () => {
      active = false;
      observer?.disconnect();
      target.replaceChildren();
    };
  }, [challenge.data, challenge.loading, fullWidth, scriptReady]);

  if (challenge.error) return <div className="my-4"><ErrorNote message="Google sign-in is unavailable right now." onRetry={challenge.retry} /></div>;
  if (!challenge.data?.enabled) return null;

  const hideButton = busy || !!error || scriptError || challenge.loading;

  return (
    <div ref={container} className={fullWidth ? signInButtonWidth + " mt-6 space-y-3" : "my-4 space-y-3"}>
      <Script
        src="https://accounts.google.com/gsi/client"
        onReady={() => setScriptReady(true)}
        onError={() => setScriptError(true)}
      />
      <div
        ref={button}
        className={hideButton ? "hidden" : fullWidth ? "flex w-full justify-center" : ""}
      />
      {busy && (
        <p role="status" className={fullWidth ? "text-center text-sm text-graphite" : "text-sm text-graphite"}>
          {linking ? "Connecting Google…" : "Signing in with Google…"}
        </p>
      )}
      {scriptError && <ErrorNote message="Google sign-in didn’t load. Reload the page to try again." />}
      {error && (
        <ErrorNote message={error} onRetry={() => {
          setError(null);
          challenge.retry();
        }} />
      )}
      {dividerLabel && (
        <div className="flex items-center gap-3 pt-2 text-[0.875rem] text-graphite">
          <span aria-hidden className="h-px flex-1 bg-line" />
          <span>{dividerLabel}</span>
          <span aria-hidden className="h-px flex-1 bg-line" />
        </div>
      )}
    </div>
  );
}
