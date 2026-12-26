import { post, request } from "./http";
import type { LanguageCode } from "@/lib/languages";

export type CoachingLanguage = Extract<LanguageCode, "en-IN" | "hi-IN" | "ta-IN">;

export type CoachingQuestion = { id: string; stem: string; code: string; options: string[] };

export type CoachingExplanation = {
  correct: boolean;
  focus: string;
  language: CoachingLanguage;
  text: string;
  prompt: string;
  lesson: { topic_id: string; title: string };
  prism_available: boolean;
};

export type CoachingFollowUp = {
  question: CoachingQuestion;
  language: CoachingLanguage;
  feedback: { status: "prism" | "skipped" | "unavailable"; revisit: string | null };
};

export type CoachingGrade = { correct: boolean; text: string; language: CoachingLanguage };

const path = "/me/coaching";

export const coachingApi = {
  starter: () => request<CoachingQuestion>(path),
  explain: (choice: number, language: CoachingLanguage) =>
    post<CoachingExplanation>(`${path}/explain`, { choice, language }),
  followUp: (choice: number, language: CoachingLanguage, answer?: string) =>
    post<CoachingFollowUp>(`${path}/follow-up`, { choice, language, answer }),
  grade: (id: string, choice: number, language: CoachingLanguage) =>
    post<CoachingGrade>(`${path}/grade`, { id, choice, language }),
};
