import { post, request } from "./http";

export type ReviewQuestion = { question: string; answer: string };

export const reviewApi = {
  available: () => request<{ enabled: boolean }>("/me/review-questions"),
  generate: (kind: "note" | "lesson", id: string) =>
    post<{ questions: ReviewQuestion[] }>("/me/review-questions", { kind, id }),
  feedback: (questionId: string, attemptId: string) =>
    post<{ revisit: string[] }>(`/questions/${encodeURIComponent(questionId)}/practice-feedback`, { attempt_id: attemptId }),
};
