"use client";

import { useEffect, useState } from "react";
import { studyNotesApi, type StudyNote } from "@/lib/api/study-notes";
import { ApiError } from "@/lib/api";
import { LANGUAGES, htmlLang, isLanguage, type LanguageCode } from "@/lib/languages";
import { ListenButton } from "./listen-button";
import { VoiceInput } from "./voice-input";
import { StudyNoteImport } from "./study-note-import";
import { ReviewQuestions } from "./review-questions";
import { StudyNoteTranslation } from "./study-note-translation";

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
    try {
      const note = await studyNotesApi.save(draft, language);
      setNotes((saved) => [note, ...(saved ?? [])]);
      setDraft((current) => current === draft ? "" : current);
      setNotice("Note saved.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "The note couldn’t be saved. Your draft is still here.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="study-notes-heading" className="rounded-panel border border-line bg-surface p-4 sm:p-5">
      <div className="border-l-2 border-accent pl-3">
        <h2 id="study-notes-heading" className="font-extrabold">Study notes</h2>
        <p className="text-sm text-graphite">
          {sampleAccount ? "Sample sessions are temporary. Sign in to your own account to save notes." : "Capture one idea you want to remember."}
        </p>
      </div>
      {!sampleAccount && <form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <label htmlFor="study-note-language" className="block text-sm font-bold">Note language</label>
        <select id="study-note-language" value={language} onChange={(event) => {
          if (isLanguage(event.target.value)) setLanguage(event.target.value);
        }} className="min-h-10 max-w-full rounded-field border border-rule bg-surface px-2">
          {LANGUAGES.map(({ code, label }) => <option key={code} value={code} lang={htmlLang(code)}>{label}</option>)}
        </select>
        <label htmlFor="study-note-draft" className="sr-only">Study note draft</label>
        <textarea id="study-note-draft" lang={htmlLang(language)} dir="auto" value={draft} onChange={(event) => setDraft(event.target.value)}
          maxLength={8000} rows={5} placeholder="Write a takeaway or a question to revisit."
          className="block w-full rounded-field border border-rule bg-surface p-3 text-sm" />
        <div className="flex flex-wrap items-center gap-2">
          {canDictate && <VoiceInput studentId={studentId} language={language} disabled={saving} label="Record a study note"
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
            className="min-h-11 rounded-field bg-accent px-3 text-sm font-bold text-white hover:bg-accent-strong disabled:opacity-50">
            {saving ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>}
      {canImport && <StudyNoteImport language={language} onDraft={(text, importedLanguage) => {
        setLanguage(importedLanguage);
        setDraft((current) => [current, text].filter(Boolean).join("\n\n").slice(0, 8000));
        setNotice("Review the extracted text before saving.");
      }} />}
      {notice && <p role="status" className="mt-2 text-sm text-graphite">{notice}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {!!notes?.length && (
        <ul aria-label="Saved study notes" className="mt-4 divide-y divide-line border-t border-line">
          {notes.map((note) => (
            <li key={note.id} className="py-3 text-sm">
              <p dir="auto" lang={htmlLang(note.language)} className="break-words whitespace-pre-wrap">{note.text}</p>
              <ListenButton studentId={studentId} text={note.text} language={note.language} />
              <StudyNoteTranslation note={note} />
              <ReviewQuestions kind="note" id={note.id} enabled={canGenerate} />
            </li>
          ))}
        </ul>
      )}
      {nextCursor && (
        <button type="button" disabled={loadingOlder} onClick={() => void loadOlder()}
          className="mt-3 min-h-9 rounded-field border border-rule px-3 text-sm font-bold hover:border-ink disabled:opacity-50">
          {loadingOlder ? "Loading older notes…" : "Load older notes"}
        </button>
      )}
    </section>
  );
}
