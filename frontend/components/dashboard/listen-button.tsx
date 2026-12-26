"use client";

import { useEffect, useRef, useState } from "react";
import { chatApi } from "@/lib/api";
import type { LanguageCode } from "@/lib/languages";
import { SpeakerIcon, StopIcon } from "@/components/ui/icons";
import { StopSymbol, VolumeSymbol } from "@/components/ui/symbols";

let stopCurrent: (() => void) | null = null;

export function ListenButton({ studentId, text, language, pill = false }: { studentId: string; text: string; language: LanguageCode; pill?: boolean }) {
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [error, setError] = useState<string | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0);
  const stopRef = useRef<() => void>(() => {});

  const stop = () => {
    run.current++;
    player.current?.pause();
    player.current = null;
    if (stopCurrent === stopRef.current) stopCurrent = null;
    setState("idle");
  };

  useEffect(() => {
    stopRef.current = stop;
  });

  useEffect(
    () => () => {
      run.current++;
      player.current?.pause();
    },
    [],
  );

  async function listen() {
    stopCurrent?.();
    const mine = ++run.current;
    const stopMine = () => stopRef.current();
    stopRef.current = stop;
    stopCurrent = stopMine;
    setError(null);
    setState("loading");
    const audio = new Audio();
    player.current = audio;
    try {
      const { audios, mime } = await chatApi.speak(studentId, { text, language });
      for (const part of audios) {
        if (run.current !== mine) return;
        audio.src = `data:${mime};base64,${part}`;
        await audio.play();
        if (run.current !== mine) {
          audio.pause();
          return;
        }
        setState("playing");
        await new Promise<void>((resolve, reject) => {
          audio.onended = () => resolve();
          audio.onpause = () => resolve();
          audio.onerror = () => reject(new Error("The audio could not be played."));
        });
      }
    } catch (e) {
      if (run.current === mine) setError(e instanceof Error ? e.message : "The audio could not be played.");
    } finally {
      if (run.current === mine) setState("idle");
    }
  }

  return (
    <div className={pill ? "" : "mt-2"}>
      <button
        type="button"
        onClick={() => (state === "idle" ? void listen() : stop())}
        className={
          pill
            ? "inline-flex min-h-10 items-center gap-1 rounded-full bg-sage-container px-4 text-label-sm text-on-sage hover:bg-sage"
            : "inline-flex h-8 items-center gap-1.5 rounded-field border border-line px-2.5 text-[0.8125rem] font-bold hover:border-ink"
        }
      >
        {pill ? (
          state === "idle" ? <VolumeSymbol className="size-4" /> : <StopSymbol className="size-4" />
        ) : state === "idle" ? (
          <SpeakerIcon className="size-4" />
        ) : (
          <StopIcon className="size-4" />
        )}
        {state === "idle" ? "Listen" : state === "loading" ? "Preparing…" : "Stop"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-[0.8125rem] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
