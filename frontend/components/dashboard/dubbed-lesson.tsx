"use client";

import { useEffect, useState } from "react";
import { lessonDubApi } from "@/lib/api/lesson-dub";
import { LANGUAGES } from "@/lib/languages";

export function DubAudio({ topic, languages, preview = false }: {
  topic: string;
  languages: string[];
  preview?: boolean;
}) {
  return (
    <ul className="space-y-3">
      {languages.map((code) => {
        const label = LANGUAGES.find((language) => language.code === code)?.label ?? code;
        return (
          <li key={code}>
            <p className="font-bold" lang={code}>{label}</p>
            <audio controls preload="none" className="mt-1 w-full" aria-label={`${label} lesson recording`}
              src={lessonDubApi.asset(topic, code, "audio", preview)} />
            <a href={lessonDubApi.asset(topic, code, "srt", preview)} target="_blank" rel="noreferrer"
              className="text-sm font-bold text-accent underline">Open captions</a>
          </li>
        );
      })}
    </ul>
  );
}

export function DubbedLesson({ topic }: { topic: string }) {
  const [languages, setLanguages] = useState<string[]>([]);
  useEffect(() => {
    if (topic !== "MOD_001_01") return;
    let active = true;
    void lessonDubApi.available(topic).then((result) => {
      if (active) setLanguages(result.languages);
    }, () => {});
    return () => { active = false; };
  }, [topic]);

  if (!languages.length) return null;
  return (
    <details className="rounded-field bg-chalk p-3">
      <summary className="cursor-pointer font-bold">Listen to this micro-lesson</summary>
      <div className="mt-3"><DubAudio topic={topic} languages={languages} /></div>
    </details>
  );
}
