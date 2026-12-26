"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { chatApi } from "@/lib/api";
import { isLanguage, type LanguageCode } from "@/lib/languages";
import { readBase64 } from "@/lib/read-base64";
import { MicSymbol, StopSymbol } from "@/components/ui/symbols";

const MAX_SECONDS = 28;
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export type VoiceState = "idle" | "starting" | "recording" | "sending";
type Recording = { audio: string; mime: string; language: LanguageCode };

const micProblem = (e: unknown) => {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "Microphone access is blocked. Allow it in your browser settings, or type instead.";
  if (name === "NotFoundError") return "No microphone was found. You can type instead.";
  if (e instanceof DOMException) return "The microphone could not be opened. Check your browser settings, or type instead.";
  return e instanceof Error ? e.message : "Voice input did not work. You can type instead.";
};

export function VoiceInput({
  studentId,
  language,
  disabled,
  onText,
  onError,
  onTranscribe,
  label = "Speak",
  onState,
}: {
  studentId: string;
  language: LanguageCode;
  disabled: boolean;
  onText: (text: string, language: LanguageCode) => void;
  onError: (message: string | null) => void;
  onTranscribe?: (input: Recording) => Promise<{ text: string; language: string }>;
  label?: string;
  onState?: (state: VoiceState, seconds: number) => void;
}) {
  const [state, setState] = useState<VoiceState>("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const live = useRef(true);

  const report = useRef(onState);
  useEffect(() => {
    report.current = onState;
  });
  useEffect(() => report.current?.(state, seconds), [state, seconds]);

  const release = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    recorder.current = null;
  }, []);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      release();
    };
  }, [release]);

  useEffect(() => {
    if (state !== "recording") return;
    const started = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - started) / 1000);
      setSeconds(passed);
      if (passed >= MAX_SECONDS && recorder.current?.state === "recording") recorder.current.stop();
    }, 250);
    return () => clearInterval(timer);
  }, [state]);

  async function finish(chunks: Blob[], mime: string) {
    release();
    if (!live.current) return;
    setState("sending");
    try {
      const audio = await readBase64(new Blob(chunks, { type: mime }));
      const input = { audio, mime, language };
      const heard = await (onTranscribe ? onTranscribe(input) : chatApi.transcribe(studentId, input));
      if (live.current) onText(heard.text, isLanguage(heard.language) ? heard.language : language);
    } catch (e) {
      if (live.current) onError(micProblem(e));
    } finally {
      if (live.current) setState("idle");
    }
  }

  async function start() {
    onError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onError("Voice input needs a secure (https) page and a recent browser. You can type instead.");
      return;
    }
    setState("starting");
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true } });
      if (!live.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(media, { mimeType, audioBitsPerSecond: 32000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => void finish(chunks, rec.mimeType || mimeType || "audio/webm");
      recorder.current = rec;
      rec.start();
      setSeconds(0);
      setState("recording");
    } catch (e) {
      release();
      if (!live.current) return;
      setState("idle");
      onError(micProblem(e));
    }
  }

  const recording = state === "recording";
  const waiting = state === "sending" || state === "starting";
  return (
    <button
      type="button"
      disabled={waiting || (disabled && !recording)}
      onClick={() => (recording ? recorder.current?.stop() : void start())}
      className={
        "inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-full px-4 text-label disabled:opacity-60 " +
        (recording ? "bg-danger-wash text-danger" : "bg-panel text-ink hover:bg-panel-hover")
      }
    >
      {waiting ? (
        <>
          <span aria-hidden className="size-[18px] animate-spin rounded-full border-2 border-rule border-t-ink" />
          {state === "sending" ? "Transcribing…" : "Starting…"}
        </>
      ) : recording ? (
        <>
          <StopSymbol className="size-[18px]" />
          Stop<span className="sr-only"> recording</span>
          <span className="tabular-nums">({MAX_SECONDS - seconds}s left)</span>
        </>
      ) : (
        <>
          <MicSymbol className="size-[18px]" />
          {label}
        </>
      )}
    </button>
  );
}
