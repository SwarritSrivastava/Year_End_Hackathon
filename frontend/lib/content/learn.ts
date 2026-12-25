import { request } from "@/lib/api/http";

export type LearnQuestion = { id: string; q: string; answer: string; points: string[]; minutes: number; level: string };
export type LearnTopic = {
  topic_id: string;
  title: string;
  objective: string;
  minutes: number;
  explanation: string;
  example: { problem: string; steps: string[]; result: string } | null;
  mistake: string;
  questions: LearnQuestion[];
  links: { title: string; url: string }[];
};
export type LearnTask = { id: string; title: string; prompt: string; criteria: string[]; minutes: number; link: { title: string; url: string } | null };
type LearnData = { version: string; topics: Record<string, LearnTopic[]>; tasks: Record<string, LearnTask[]> };

let cache: Promise<LearnData> | null = null;

export function loadLearn(): Promise<LearnData> {
  cache ??= request<LearnData>("/lessons").catch((error) => {
    cache = null;
    throw error;
  });
  return cache;
}

export const pickTopic = (topics: LearnTopic[] | undefined, topicId?: string | null): LearnTopic | null =>
  (topicId && topics?.find((t) => t.topic_id === topicId)) || null;
