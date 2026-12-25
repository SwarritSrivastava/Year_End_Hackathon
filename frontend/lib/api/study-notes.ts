import type { LanguageCode } from "@/lib/languages";
import { post, request } from "./http";

export type StudyNote = {
  id: string;
  text: string;
  language: LanguageCode;
  created_at: string;
};

export type DocumentImport = {
  id: string;
  status: "submitting" | "pending" | "completed" | "partially_completed" | "failed" | "rejected" | "unknown" | "submit_failed" | "expired";
  language: LanguageCode;
  text: string | null;
  created_at: string;
  submitted_at: string;
};

export type StudyNotePage = {
  notes: StudyNote[];
  next_cursor: string | null;
  dictate: boolean;
  document_import: boolean;
  review_questions: boolean;
};

export const studyNotesApi = {
  list: (before?: string | null) =>
    request<StudyNotePage>(before ? `/me/notes?before=${encodeURIComponent(before)}` : "/me/notes"),
  save: (text: string, language: LanguageCode) => post<StudyNote>("/me/notes", { text, language }),
  dictate: (input: { audio: string; mime: string; language: LanguageCode }) =>
    post<{ text: string; language: LanguageCode; degraded: boolean }>("/me/notes/dictate", input),
  latestImport: () => request<DocumentImport | null>("/me/notes/imports"),
  importPdf: (pdf: string, language: LanguageCode) => post<DocumentImport>("/me/notes/imports", { pdf, language }),
  importStatus: (id: string) => request<DocumentImport>(`/me/notes/imports/${encodeURIComponent(id)}`),
  translate: (id: string, language: LanguageCode) =>
    post<{ text: string; language: LanguageCode }>(`/me/notes/${encodeURIComponent(id)}/translate`, { language }),
};
