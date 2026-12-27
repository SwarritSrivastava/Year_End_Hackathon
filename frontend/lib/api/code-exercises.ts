import { request } from "./http";

export type CodeProgress = {
  exercise_id: string;
  attempts: number;
  passed_at: string;
};

export const codeExercisesApi = {
  list: (studentId: string) => request<{ progress: CodeProgress[] }>("/me/code-exercises", {
    headers: { "X-Manabi-Student": studentId },
  }),
  record: (studentId: string, exerciseId: string, passed: boolean) =>
    request<Omit<CodeProgress, "passed_at"> & { passed_at: string | null; tier: "practice" }>("/me/code-exercises/attempt", {
      method: "POST",
      headers: { "X-Manabi-Student": studentId },
      body: JSON.stringify({ exercise_id: exerciseId, passed }),
    }),
};
