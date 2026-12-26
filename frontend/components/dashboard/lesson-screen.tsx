"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ErrorNote } from "@/components/ui/states";
import { loadLearn } from "@/lib/content/learn";
import { findLessonTopic } from "@/lib/content/lesson-topics";
import { useAsync } from "@/lib/use-async";
import { useScreenContext } from "./context";
import { LessonContent } from "./learn-panel";
import { PageSkeleton } from "./page-bits";

export function LessonScreen() {
  const topicId = useSearchParams().get("topic") ?? "";
  const catalogue = useAsync(loadLearn, []);
  const topic = catalogue.data ? findLessonTopic(catalogue.data.topics, topicId) : null;

  useScreenContext(topic ? {
    screen: `the ${topic.title} lesson`,
    facts: `Lesson title: ${topic.title}\nObjective: ${topic.objective}`,
    suggestions: [`Explain ${topic.title} with a worked example`],
  } : { screen: "the lesson page", facts: "", suggestions: [] });

  if (catalogue.error) return <ErrorNote message={catalogue.error} onRetry={catalogue.retry} />;
  if (catalogue.loading) return <PageSkeleton title="Lesson" />;

  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/today" className="inline-flex min-h-9 items-center font-bold text-accent underline underline-offset-4">
        Back to Today
      </Link>
      {topic ? (
        <article className="rounded-panel border border-line bg-surface p-4 sm:p-6">
          <LessonContent key={topic.topic_id} topic={topic} standalone />
        </article>
      ) : (
        <div className="rounded-panel border border-line bg-surface p-5">
          <h1 className="text-xl font-extrabold">Lesson not found</h1>
          <p className="mt-2 text-graphite">Open a lesson from Today or from an Ask Manabi citation.</p>
        </div>
      )}
    </div>
  );
}
