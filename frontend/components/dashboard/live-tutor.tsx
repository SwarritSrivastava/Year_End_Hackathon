"use client";

import { BrowserAudioInterface, ConversationAgent, InteractionType } from "@sarvam/voice-agents-sdk/browser";
import { useEffect, useRef, useState } from "react";
import { WaveSymbol } from "@/components/ui/symbols";
import { request } from "@/lib/api/http";
import { cancelableTutorAudio } from "@/lib/live-tutor-audio";

type Deployment = { org_id: string; workspace_id: string; app_id: string; version: number };
type Session = { agent: ConversationAgent; audio: ReturnType<typeof cancelableTutorAudio>; timer?: number };

function stopSession(session: Session) {
  window.clearTimeout(session.timer);
  void session.audio.stop();
  void session.agent.stop().catch(() => {});
}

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
      if (session) stopSession(session);
    };
  }, []);

  function end(session: Session) {
    if (sessionRef.current !== session) return;
    sessionRef.current = null;
    setState("idle");
    stopSession(session);
  }

  function reportError(cause?: unknown) {
    setError(cause instanceof DOMException && cause.name === "NotAllowedError"
      ? "Microphone access was denied. You can still type to Manabi."
      : "The live tutor could not connect. You can still type or record a voice question.");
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
      const audio = cancelableTutorAudio(new BrowserAudioInterface(16000), () => {
        if (!session || sessionRef.current !== session) return;
        const current = session;
        window.clearTimeout(current.timer);
        setState("connected");
        current.timer = window.setTimeout(() => end(current), 180_000);
      }, (cause) => {
        if (!session || sessionRef.current !== session) return;
        end(session);
        reportError(cause);
      });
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
        audioInterface: audio,
        endCallback: async () => {
          if (session) end(session);
        },
      });
      const current = { agent, audio, timer: window.setTimeout(() => {
        if (sessionRef.current !== current) return;
        end(current);
        reportError();
      }, 30_000) };
      session = current;
      sessionRef.current = current;
      setState("connecting");
      await agent.start();
      if (sessionRef.current !== current) {
        stopSession(current);
        return;
      }
      await agent.waitForDisconnect();
      end(current);
    } catch (cause) {
      if (session && sessionRef.current !== session) return;
      if (session) end(session);
      reportError(cause);
    }
  }

  if (!deployment) return null;
  return (
    <>
      <button type="button" onClick={() => {
        const session = sessionRef.current;
        if (session) end(session);
        else void start();
      }} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-sage-container px-4 text-label-sm text-on-sage hover:bg-sage">
        <WaveSymbol className="size-4" />
        {state === "idle" ? "Start live tutor" : state === "connecting" ? "Cancel connection" : "End live tutoring"}
      </button>
      <span role="status" className="basis-full text-label-sm text-graphite empty:hidden">
        {state === "idle" ? "" : state === "connecting" ? "Connecting to the live tutor…" : "Live tutor on. Your microphone is on, for up to 3 minutes."}
      </span>
      {error && <p role="alert" className="basis-full text-body-sm text-danger">{error}</p>}
    </>
  );
}
