"use client";

import { adminApi } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ErrorNote, Loading } from "@/components/ui/states";
import { studioCard } from "@/components/studio/styles";
import { Pill } from "./ui";

export function SkillsTab() {
  const content = useAsync(() => adminApi.content(), []);
  if (content.error) return <ErrorNote message={content.error} onRetry={content.retry} />;
  if (!content.data) return <Loading label="Loading the skills…" />;
  const names = new Map(content.data.skills.map((s) => [s.skill_id, s.name]));
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {content.data.skills.map((s) => (
        <li key={s.skill_id} className={studioCard + " p-5"}>
          <h2 className="text-headline-sm">{s.name}</h2>
          <p className="mt-1 text-[0.9375rem] text-graphite">{s.description}</p>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            <Pill tone={s.lessons ? "good" : "warn"}>{s.lessons ? `${s.lessons} lessons` : "No lessons yet"}</Pill>
            <Pill tone="good">{s.questions} questions</Pill>
          </p>
          {s.prerequisites.length > 0 && (
            <p className="mt-2 text-[0.875rem] text-graphite">Comes after {s.prerequisites.map((id) => names.get(id) ?? id).join(", ")}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
