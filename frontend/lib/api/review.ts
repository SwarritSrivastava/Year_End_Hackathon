import { post, request } from "./http";

export type ReviewQuestion = { question: string; answer: string };
export type StudySection = { heading: string; text: string };

export const reviewApi = {
  available: () => request<{ enabled: boolean }>("/me/review-questions"),
  generate: (kind: "note" | "lesson", id: string, section?: number) =>
    post<{ questions: ReviewQuestion[] }>("/me/review-questions", { kind, id, section }),
  sections: (noteId: string) =>
    request<{ sections: StudySection[] }>(`/me/review-questions/notes/${encodeURIComponent(noteId)}/sections`),
  feedback: (questionId: string, attemptId: string) =>
    post<{ revisit: string[] }>(`/questions/${encodeURIComponent(questionId)}/practice-feedback`, { attempt_id: attemptId }),
};
