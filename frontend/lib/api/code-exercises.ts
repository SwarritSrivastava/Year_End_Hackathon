import { post, request } from "./http";

export type CodeProgress = {
  exercise_id: string;
  attempts: number;
  passed_at: string;
};

export const codeExercisesApi = {
  list: () => request<{ progress: CodeProgress[] }>("/me/code-exercises"),
  record: (exerciseId: string, passed: boolean) =>
    post<Omit<CodeProgress, "passed_at"> & { passed_at: string | null; tier: "practice" }>(
      "/me/code-exercises/attempt", { exercise_id: exerciseId, passed },
    ),
};
