"use client";

import { useEffect, useState } from "react";
import { reviewApi } from "@/lib/api/review";
import type { StudyNote } from "@/lib/api/study-notes";
import { htmlLang } from "@/lib/languages";
import { useAsync } from "@/lib/use-async";
import { ErrorNote } from "@/components/ui/states";
import { ReviewQuestions } from "./review-questions";

export function PdfStudy({ note, canGenerate }: { note: StudyNote; canGenerate: boolean }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className="mt-3 rounded-field border border-line p-3" onToggle={(event) => {
      if (event.currentTarget.open) setOpened(true);
    }}>
      <summary className="cursor-pointer font-bold">Study this text in sections</summary>
      {opened && <StudyOutline note={note} canGenerate={canGenerate} />}
    </details>
  );
}

function StudyOutline({ note, canGenerate }: { note: StudyNote; canGenerate: boolean }) {
  const outline = useAsync(() => reviewApi.sections(note.id), [note.id]);
  const [done, setDone] = useState<number[]>([]);
  const [saveError, setSaveError] = useState(false);
  const key = `manabi:study-sections:${note.id}`;

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(saved)) setDone(saved.filter((index) => Number.isInteger(index) && index >= 0));
    } catch {
      setSaveError(true);
    }
  }, [key]);

  function mark(index: number, checked: boolean) {
    const next = checked ? [...done, index] : done.filter((item) => item !== index);
    setDone(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }

  if (outline.error) return <ErrorNote message={outline.error} onRetry={outline.retry} />;
  if (!outline.data) return <p className="mt-2" role="status">Preparing your study outline…</p>;
  const sections = outline.data.sections;
  if (!sections.length) return <p className="mt-2">There’s no text to study.</p>;

  return (
    <div className="mt-2 space-y-2">
      <p className="text-graphite">
        {done.filter((index) => index < sections.length).length} of {sections.length} read · self-study only
      </p>
      {saveError && <p role="status" className="text-graphite">This browser couldn’t save your reading progress.</p>}
      <ol className="space-y-2">
        {sections.map((section, index) => (
          <li key={index} className="rounded-field bg-chalk p-3">
            <details>
              <summary className="cursor-pointer font-bold" dir="auto">{section.heading}</summary>
              <p className="mt-2 whitespace-pre-wrap break-words" dir="auto" lang={htmlLang(note.language)}>{section.text}</p>
              {canGenerate && <ReviewQuestions kind="note" id={note.id} section={index} enabled />}
            </details>
            <label className="mt-2 flex min-h-8 items-center gap-2">
              <input type="checkbox" aria-label={`Mark section ${index + 1} read: ${section.heading}`} checked={done.includes(index)} onChange={(event) => mark(index, event.currentTarget.checked)} />
              Mark section read
            </label>
          </li>
        ))}
      </ol>
    </div>
  );
}
