"use client";

import { useEffect, useState } from "react";
import { studyNotesApi, type StudyNote } from "@/lib/api/study-notes";
import { ApiError } from "@/lib/api";
import { LANGUAGES, htmlLang, languageOption, isLanguage, type LanguageCode } from "@/lib/languages";
import { pillDark, pillPanel } from "@/components/studio/styles";
import { ListenButton } from "./listen-button";
import { VoiceInput } from "./voice-input";
import { StudyNoteImport } from "./study-note-import";
import { ReviewQuestions } from "./review-questions";
import { StudyNoteTranslation } from "./study-note-translation";
import { PdfStudy } from "./pdf-study";

export function StudyNotes({ studentId }: { studentId: string }) {
  const [notes, setNotes] = useState<StudyNote[] | null>(null);
  const [canDictate, setCanDictate] = useState(false);
  const [canImport, setCanImport] = useState(false);
  const [canGenerate, setCanGenerate] = useState(false);
  const [draft, setDraft] = useState("");
  const [language, setLanguage] = useState<LanguageCode>("en-IN");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [sampleAccount, setSampleAccount] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  useEffect(() => {
    let active = true;
    void studyNotesApi.list().then(({ notes, next_cursor, dictate, document_import, review_questions }) => {
      if (!active) return;
      setNotes((existing) => [...(existing?.filter((note) => !notes.some((loaded) => loaded.id === note.id)) ?? []), ...notes]);
      setNextCursor(next_cursor);
      setCanDictate(dictate);
      setCanImport(document_import);
      setCanGenerate(review_questions);
    }, (error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 403) setSampleAccount(true);
      else setError("Saved notes couldn’t be loaded. Your draft can still be edited.");
    });
    return () => { active = false; };
  }, []);

  async function loadOlder() {
    if (!nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    setError(null);
    try {
      const page = await studyNotesApi.list(nextCursor);
      setNotes((existing) => {
        const seen = new Set((existing ?? []).map((note) => note.id));
        return [...(existing ?? []), ...page.notes.filter((note) => !seen.has(note.id))];
      });
      setNextCursor(page.next_cursor);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Older notes could not be loaded.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    setNotice(null);
    setJustSaved(false);
    try {
      const note = await studyNotesApi.save(draft, language);
      setNotes((saved) => [note, ...(saved ?? [])]);
      setDraft((current) => current === draft ? "" : current);
      setJustSaved(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The note couldn’t be saved. Your draft is still here.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="study-notes-heading" className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="study-notes-heading" className="text-headline-sm">Study notes</h2>
        {draft.trim() ? <span className="rounded-full bg-panel px-2 py-1 text-label-sm text-graphite">Not saved yet</span>
          : justSaved && <span role="status" className="rounded-full bg-success-container px-2 py-1 text-label-sm text-on-success">Saved</span>}
      </div>
      {sampleAccount && <p className="text-body-sm text-graphite">Sample sessions are temporary. Sign in to your own account to save notes.</p>}
      {!sampleAccount && <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <label htmlFor="study-note-draft" className="sr-only">Study note draft</label>
        <textarea id="study-note-draft" lang={htmlLang(language)} dir="auto" value={draft} onChange={(event) => setDraft(event.target.value)}
          maxLength={8000} rows={5} placeholder="Write a takeaway or a question to revisit."
          className="block w-full rounded-field border border-line bg-chalk p-2 text-body-sm max-sm:text-base focus:border-ink focus:ring-2 focus:ring-ink/20 focus:outline-none focus-visible:outline-none" />
        <div className="flex items-center gap-2">
          <label htmlFor="study-note-language" className="shrink-0 text-label-sm text-graphite">Note language</label>
          <select id="study-note-language" value={language} onChange={(event) => {
            if (isLanguage(event.target.value)) setLanguage(event.target.value);
          }} className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-3 text-label">
            {LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={htmlLang(l.code)}>{languageOption(l)}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canDictate && <VoiceInput studentId={studentId} language={language} disabled={saving} label="Record"
            onTranscribe={async (input) => {
              setNotice(null);
              const result = await studyNotesApi.dictate(input);
              setNotice(result.degraded ? "The recording wasn’t cleaned up. Review the raw transcript before saving." : "Review the recording draft before saving.");
              return result;
            }}
            onText={(text, heardLanguage) => {
              setLanguage(heardLanguage);
              setDraft((current) => [current, text].filter(Boolean).join("\n\n").slice(0, 8000));
            }}
            onError={setError} />}
          <button type="submit" disabled={saving || !draft.trim()}
            className={pillDark}>
            {saving ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>}
      {canImport && <StudyNoteImport language={language} onDraft={(text, importedLanguage) => {
        setLanguage(importedLanguage);
        setDraft((current) => [current, text].filter(Boolean).join("\n\n").slice(0, 8000));
        setNotice("Review the extracted text before saving.");
      }} />}
      {notice && <p role="status" className="text-body-sm text-graphite">{notice}</p>}
      {error && <p role="alert" className="text-body-sm text-danger">{error}</p>}
      {!!notes?.length && (
        <ul aria-label="Saved study notes" className="mt-2 divide-y divide-line border-t border-line">
          {notes.map((note) => (
            <li key={note.id} className="py-3 text-body-sm">
              <p dir="auto" lang={htmlLang(note.language)} className="break-words whitespace-pre-wrap">{note.text}</p>
              <ListenButton studentId={studentId} text={note.text} language={note.language} />
              <StudyNoteTranslation note={note} />
              <ReviewQuestions kind="note" id={note.id} enabled={canGenerate} />
              <PdfStudy note={note} canGenerate={canGenerate} />
            </li>
          ))}
        </ul>
      )}
      {nextCursor && (
        <button type="button" disabled={loadingOlder} onClick={() => void loadOlder()}
          className={pillPanel}>
          {loadingOlder ? "Loading older notes…" : "Load older notes"}
        </button>
      )}
    </section>
  );
}
