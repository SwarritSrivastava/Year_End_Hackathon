"use client";

import { useEffect, useId, useState } from "react";
import { chatApi } from "@/lib/api";
import { LANGUAGES, loadLanguage, type LanguageCode } from "@/lib/languages";
import { pillDark } from "@/components/studio/styles";
import { ListenButton } from "./listen-button";

type Explained = { text: string; language: LanguageCode; translated: boolean };

export function ExplainInMyLanguage({ studentId, text, translateOnly = false }: {
  studentId: string; text: string; translateOnly?: boolean;
}) {
  const id = useId();
  const [language, setLanguage] = useState<LanguageCode>("en-IN");
  const [result, setResult] = useState<Explained | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLanguage(loadLanguage());
  }, []);

  if (!text.trim()) return null;

  async function explain() {
    setBusy(true);
    setError(null);
    try {
      const out = await chatApi.explain(studentId, { text, language });
      setResult({ text: out.text, language: out.language as LanguageCode, translated: out.translated });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That explanation couldn't be translated. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const name = LANGUAGES.find((l) => l.code === language)?.name ?? "English";
  const action = translateOnly ? "Translate" : "Explain";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-[0.9375rem] font-bold" htmlFor={id}>
          {action} in
        </label>
        <select
          id={id}
          value={language}
          disabled={busy}
          onChange={(e) => {
            setLanguage(e.target.value as LanguageCode);
            setResult(null);
            setError(null);
          }}
          className="min-h-10 rounded-field border border-line bg-surface px-2 text-[0.9375rem]"
        >
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code} lang={l.code}>
              {l.name === l.label ? l.name : `${l.name} (${l.label})`}
            </option>
          ))}
        </select>
        {language === "en-IN" ? (
          <ListenButton studentId={studentId} text={text} language="en-IN" pill />
        ) : (
          <button type="button" disabled={busy} onClick={() => void explain()} className={pillDark}>
            {busy ? "Translating…" : `${action} in ${name}`}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-[0.9375rem] text-danger">
          {error}
        </p>
      )}
      {result && (
        <div className="rounded-field bg-pen-wash p-3">
          <p lang={result.language} className="whitespace-pre-wrap">
            {result.text}
          </p>
          {!result.translated && <p className="mt-1 text-[0.875rem] text-graphite">Translation is unavailable right now — showing the English.</p>}
          <ListenButton studentId={studentId} text={result.text} language={result.language} pill />
        </div>
      )}
    </div>
  );
}
