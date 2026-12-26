import { post, request } from "./http";

export type DubStatus = { enabled: boolean; topic: string; status: string; published: boolean; languages: string[] };
const base = process.env.NEXT_PUBLIC_API_BASE ?? "/api/app";
const clip = "/admin/lesson-dub";

export const lessonDubApi = {
  status: () => request<DubStatus>(clip),
  start: (audio: string) => post<{ status: string }>(clip, { audio }),
  generate: () => post<{ status: string }>(`${clip}/generate`),
  resume: () => post<{ status: string }>(`${clip}/resume`),
  publish: () => post<DubStatus>(`${clip}/publish`),
  available: (topic: string) => request<{ languages: string[] }>(`/lessons/dub/${encodeURIComponent(topic)}`),
  asset: (topic: string, code: string, format: "audio" | "srt", preview = false) => {
    const path = preview ? clip : `/lessons/dub/${encodeURIComponent(topic)}`;
    return `${base}${path}/${encodeURIComponent(code)}/${format}`;
  },
};
