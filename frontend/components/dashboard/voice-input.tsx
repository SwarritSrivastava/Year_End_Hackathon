"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { chatApi } from "@/lib/api";
import { isLanguage, type LanguageCode } from "@/lib/languages";
import { MicIcon, StopIcon } from "@/components/ui/icons";

const MAX_SECONDS = 28;
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

type State = "idle" | "starting" | "recording" | "sending";
type Recording = { audio: string; mime: string; language: LanguageCode };

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("The recording could not be read."));
    reader.readAsDataURL(blob);
  });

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
  label = "Ask by voice",
}: {
  studentId: string;
  language: LanguageCode;
  disabled: boolean;
  onText: (text: string, language: LanguageCode) => void;
  onError: (message: string | null) => void;
  onTranscribe?: (input: Recording) => Promise<{ text: string; language: string }>;
  label?: string;
}) {
  const [state, setState] = useState<State>("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const live = useRef(true);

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
      const audio = await toBase64(new Blob(chunks, { type: mime }));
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
      aria-label={recording ? "Stop recording" : state === "sending" ? "Writing down what you said" : label}
      title={recording ? "Stop recording" : label}
      className={`flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-field border px-3 font-bold disabled:opacity-50 ${
        recording ? "border-danger bg-danger-wash text-danger" : "border-rule hover:border-ink"
      }`}
    >
      {waiting ? (
        <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
      ) : recording ? (
        <>
          <StopIcon />
          <span className="text-[0.8125rem] tabular-nums">{MAX_SECONDS - seconds}s</span>
        </>
      ) : (
        <>
          <MicIcon />
          {onTranscribe && <span>{label}</span>}
        </>
      )}
    </button>
  );
}
