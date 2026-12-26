import { Suspense } from "react";
import { LessonScreen } from "@/components/dashboard/lesson-screen";
import { PageSkeleton } from "@/components/dashboard/page-bits";

export const metadata = { title: "Lesson | Manabi" };

export default function LessonPage() {
  return (
    <Suspense fallback={<PageSkeleton title="Lesson" />}>
      <LessonScreen />
    </Suspense>
  );
}
