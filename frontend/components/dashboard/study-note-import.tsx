"use client";

import { useEffect, useState } from "react";
import { studyNotesApi, type DocumentImport } from "@/lib/api/study-notes";
import type { LanguageCode } from "@/lib/languages";
import { readBase64 } from "@/lib/read-base64";

const pending = (item: DocumentImport) => item.status === "pending" || item.status === "submitting";

export function StudyNoteImport({ language, onDraft }: {
  language: LanguageCode;
  onDraft: (text: string, language: LanguageCode) => void;
}) {
  const [item, setItem] = useState<DocumentImport | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    let active = true;
    void studyNotesApi.latestImport().then((saved) => {
      if (active) setItem(saved);
    }, () => {
      if (active) setError("The previous import could not be loaded.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!item || !pending(item) || paused || uploading) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void studyNotesApi.importStatus(item.id).then((updated) => {
        if (!active) return;
        setItem(updated);
        if (pending(updated) && Date.now() - new Date(updated.submitted_at).getTime() > 300_000) setPaused(true);
      }, () => { if (active) setPaused(true); });
    }, 5000);
    return () => { active = false; window.clearTimeout(timer); };
  }, [item, paused, uploading]);

  async function checkExpired(id: string) {
    setChecking(true);
    setError(null);
    try {
      setItem(await studyNotesApi.importStatus(id));
    } catch {
      setError("The PDF status could not be loaded.");
    } finally {
      setChecking(false);
    }
  }

  async function upload(file: File) {
    setError(null);
    if (file.size > 1_000_000) {
      setError("Choose a PDF under 1 MB.");
      return;
    }
    setUploading(true);
    try {
      setItem(await studyNotesApi.importPdf(await readBase64(file), language));
      setPaused(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not import the PDF.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mt-3 space-y-2 text-sm">
      <label className="block font-bold">
        {uploading ? "Uploading PDF…" : "Import a PDF (up to 1 MB and 8 pages)"}
        <input type="file" accept=".pdf,application/pdf" disabled={uploading || checking || loading || (!!item && pending(item))}
          className="mt-1 block w-full cursor-pointer text-sm file:mr-2 file:rounded-field file:border file:border-rule file:px-2 file:py-1"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void upload(file);
          }} />
      </label>
      {item && pending(item) && (
        <p role="status" className="text-graphite">
          {paused ? "Your PDF may still be processing. " : "Reading the PDF…"}
          {paused && <button type="button" className="font-bold underline" onClick={() => setPaused(false)}>Check status</button>}
        </p>
      )}
      {item && (item.status === "completed" || item.status === "partially_completed") && (
        <p className="text-graphite">
          {item.status === "partially_completed" ? "Some pages could not be read. " : ""}
          {item.text ? <button type="button" className="font-bold underline" onClick={() => onDraft(item.text!, item.language)}>Review extracted text</button> : "No text was found in the PDF."}
        </p>
      )}
      {item?.status === "unknown" && <p role="status">The submission could not be confirmed. The app won’t send it again automatically.</p>}
      {item?.status === "expired" && (
        <p className="text-graphite">
          This PDF is taking longer than expected.{" "}
          <button type="button" disabled={checking || uploading} className="font-bold underline" onClick={() => void checkExpired(item.id)}>
            {checking ? "Checking…" : "Check status"}
          </button>{" "}or choose another PDF.
        </p>
      )}
      {item?.status === "submit_failed" && <p role="status">The PDF service couldn’t accept it this time. You can import it again.</p>}
      {(item?.status === "failed" || item?.status === "rejected") && <p role="status">This PDF could not be imported. You can choose another file or type a note.</p>}
      {error && <p role="alert" className="text-danger">{error}</p>}
    </div>
  );
}
