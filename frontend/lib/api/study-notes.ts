import type { LanguageCode } from "@/lib/languages";
import { post, request } from "./http";

export type StudyNote = {
  id: string;
  text: string;
  language: LanguageCode;
  created_at: string;
};

export const studyNotesApi = {
  list: () => request<{ notes: StudyNote[]; dictate: boolean }>("/me/notes"),
  save: (text: string, language: LanguageCode) => post<StudyNote>("/me/notes", { text, language }),
  dictate: (input: { audio: string; mime: string; language: LanguageCode }) =>
    post<{ text: string; language: LanguageCode; degraded: boolean }>("/me/notes/dictate", input),
};
