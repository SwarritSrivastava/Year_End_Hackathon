import type { LearnTopic } from "./learn";

export function pickTopic(topics: LearnTopic[] | undefined, topicId?: string | null, taskTitle?: string) {
  if (topicId) return topics?.find((topic) => topic.topic_id === topicId) ?? null;
  const title = taskTitle?.trim().replace(/ \(continues next session\)$/, "");
  return topics?.find((topic) => topic.title === title) ?? null;
}

export function findLessonTopic(catalogue: Record<string, LearnTopic[]>, topicId: string) {
  return Object.values(catalogue).flat().find((topic) => topic.topic_id === topicId) ?? null;
}
