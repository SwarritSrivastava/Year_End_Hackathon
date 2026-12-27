"use client";

import { useState } from "react";
import { DubAudio } from "@/components/dashboard/dubbed-lesson";
import { studioCard } from "@/components/studio/styles";
import { ErrorNote, Loading } from "@/components/ui/states";
import { lessonDubApi, type DubStatus } from "@/lib/api/lesson-dub";
import { readBase64 } from "@/lib/read-base64";
import { useAsync } from "@/lib/use-async";
import { btnPrimary, btnSecondary } from "./ui";

export function LessonDubTab() {
  const current = useAsync(lessonDubApi.status, []);
  const [updated, setUpdated] = useState<DubStatus | null>(null);
  const [clip, setClip] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = updated ?? current.data;
  const canUpload = state?.status === "not_started" || state?.status === "submit_failed";

  async function run(action: "start" | "generate" | "resume" | "check" | "publish") {
    setBusy(true);
    setError(null);
    try {
      if (action === "start" && clip) {
        if (clip.size > 1_000_000) throw new Error("Choose a WAV under 1 MB.");
        const audio = await readBase64(clip);
        await lessonDubApi.start(audio);
        setClip(null);
      }
      if (action === "generate") await lessonDubApi.generate();
      if (action === "resume") await lessonDubApi.resume();
      setUpdated(await (action === "publish" ? lessonDubApi.publish() : lessonDubApi.status()));
    } catch (error) {
      setError(error instanceof Error ? error.message : "The recording could not be processed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={studioCard + " max-w-2xl space-y-3 p-5 sm:p-6"}>
      <h2 className="text-headline">Abstraction and program structure</h2>
      <p className="text-sm text-graphite">
        Generate the lesson’s English intro with Bulbul and dub it into Hindi and Tamil, or upload your own original
        recording instead. This uses Sarvam credits.
      </p>
      {current.loading && !state && <Loading label="Loading the dubbing job…" />}
      {current.error && !updated && <ErrorNote message={current.error} onRetry={current.retry} />}
      {state && !state.enabled && <p>Lesson dubbing is off.</p>}
      {state?.enabled && <>
        <p role="status">Status: {state.published ? "published" : state.status.replaceAll("_", " ")}</p>
        {canUpload && (
          <label className="block text-sm font-bold">
            Original English WAV (mono PCM, 1–20 seconds)
            <input type="file" accept=".wav,audio/wav" disabled={busy} className="mt-2 block w-full"
              onChange={(event) => setClip(event.target.files?.[0] ?? null)} />
          </label>
        )}
        {state.languages.length > 0 && <DubAudio topic={state.topic} languages={state.languages} preview />}
        <div className="flex flex-wrap gap-2">
          {canUpload && <button type="button" className={btnPrimary} disabled={busy}
            onClick={() => void run("generate")}>Generate English intro and dub it</button>}
          {canUpload && <button type="button" className={btnPrimary} disabled={!clip || busy}
            onClick={() => void run("start")}>Start dub</button>}
          {state.status === "resume_available" && <button type="button" className={btnPrimary} disabled={busy}
            onClick={() => void run("resume")}>Resume existing dub</button>}
          {state.status === "ready" && !state.published && <button type="button" className={btnPrimary} disabled={busy}
            onClick={() => void run("publish")}>Publish recordings</button>}
        </div>
      </>}
      <button type="button" className={btnSecondary} disabled={busy}
        onClick={() => void run("check")}>{busy ? "Working…" : "Check status"}</button>
      {error && <ErrorNote message={error} />}
    </section>
  );
}
