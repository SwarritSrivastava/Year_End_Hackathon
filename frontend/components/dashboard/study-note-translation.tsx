"use client";

import { useState } from "react";
import { studyNotesApi, type StudyNote } from "@/lib/api/study-notes";
import { LANGUAGES, htmlLang, isLanguage, type LanguageCode } from "@/lib/languages";

export function StudyNoteTranslation({ note }: { note: StudyNote }) {
  const [target, setTarget] = useState<LanguageCode>(note.language === "en-IN" ? "hi-IN" : "en-IN");
  const [result, setResult] = useState<Awaited<ReturnType<typeof studyNotesApi.translate>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function translate() {
    setBusy(true);
    setError(null);
    try {
      setResult(await studyNotesApi.translate(note.id, target));
    } catch (error) {
      setError(error instanceof Error ? error.message : "The note could not be translated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer font-bold">Translate note</summary>
      <div className="mt-2 flex flex-wrap gap-2">
        <select aria-label="Translation language" disabled={busy} value={target} onChange={(event) => {
          if (isLanguage(event.target.value)) setTarget(event.target.value);
        }} className="min-h-9 rounded-field border border-rule bg-surface px-2">
          {LANGUAGES.filter(({ code }) => code !== note.language).map(({ code, label }) =>
            <option key={code} value={code} lang={htmlLang(code)}>{label}</option>)}
        </select>
        <button type="button" disabled={busy} onClick={() => void translate()}
          className="min-h-9 rounded-field border border-rule px-2.5 font-bold hover:border-ink disabled:opacity-50">
          {busy ? "Translating…" : "Translate"}
        </button>
      </div>
      {result && <p role="status" dir="auto" lang={htmlLang(result.language)} className="mt-2 rounded-field bg-chalk p-2 break-words whitespace-pre-wrap">{result.text}</p>}
      {error && <p role="alert" className="mt-1 text-danger">{error}</p>}
    </details>
  );
}
