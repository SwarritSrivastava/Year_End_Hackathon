"use client";

import { BrowserAudioInterface, ConversationAgent, InteractionType } from "@sarvam/voice-agents-sdk/browser";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/api/http";

type Deployment = { org_id: string; workspace_id: string; app_id: string; version: number };
type Session = { agent: ConversationAgent; timer?: number };

export function LiveTutor() {
  const [deployment, setDeployment] = useState<Deployment | null>(null);
  const [state, setState] = useState<"idle" | "connecting" | "connected">("idle");
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const base = process.env.NEXT_PUBLIC_API_BASE ?? "/api/app";

  useEffect(() => {
    let active = true;
    void request<Deployment | null>("/me/live-tutor").then((result) => {
      if (active) setDeployment(result);
    }, () => {});
    return () => {
      active = false;
      const session = sessionRef.current;
      sessionRef.current = null;
      if (session) {
        window.clearTimeout(session.timer);
        void session.agent.stop().catch(() => {});
      }
    };
  }, []);

  async function end(session: Session) {
    if (sessionRef.current !== session) return;
    sessionRef.current = null;
    window.clearTimeout(session.timer);
    setState("idle");
    await session.agent.stop().catch(() => {});
  }

  async function start() {
    if (!deployment || sessionRef.current) return;
    setError(null);
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError("Live tutoring needs microphone access on an HTTPS page. You can still type to Manabi.");
      return;
    }
    let session: Session | undefined;
    try {
      const agent = new ConversationAgent({
        apiKey: "",
        baseUrl: `${base.replace(/\/$/, "")}/me/live-tutor/`,
        config: {
          ...deployment,
          user_identifier: crypto.randomUUID(),
          user_identifier_type: "custom",
          interaction_type: InteractionType.CALL,
          input_sample_rate: 16000,
          output_sample_rate: 16000,
        },
        audioInterface: new BrowserAudioInterface(16000),
        endCallback: async () => {
          if (!session || sessionRef.current !== session) return;
          window.clearTimeout(session.timer);
          sessionRef.current = null;
          setState("idle");
        },
      });
      session = { agent };
      sessionRef.current = session;
      setState("connecting");
      await agent.start();
      if (sessionRef.current !== session) {
        await agent.stop();
        return;
      }
      if (!(await agent.waitForConnect(10))) throw new Error("Could not connect");
      if (sessionRef.current !== session) return;
      setState("connected");
      const current = session;
      session.timer = window.setTimeout(() => void end(current), 180_000);
    } catch (cause) {
      if (session && sessionRef.current !== session) return;
      if (session) await end(session);
      setError(cause instanceof DOMException && cause.name === "NotAllowedError"
        ? "Microphone access was denied. You can still type to Manabi."
        : "The live tutor could not connect. You can still type or record a voice question.");
    }
  }

  if (!deployment) return null;
  return (
    <div className="shrink-0 border-t border-line px-4 pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => {
          const session = sessionRef.current;
          if (session) void end(session);
          else void start();
        }} className="min-h-9 rounded-field border border-rule px-3 font-bold hover:border-ink">
          {state === "idle" ? "Start live tutor" : state === "connecting" ? "Cancel connection" : "End live tutoring"}
        </button>
        <span role="status" className="text-graphite">
          {state === "idle" ? "Spoken practice · up to 3 min" : state === "connecting" ? "Connecting…" : "Microphone on"}
        </span>
      </div>
      {error && <p role="alert" className="mt-1 text-danger">{error}</p>}
    </div>
  );
}
