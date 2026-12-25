import { Suspense } from "react";
import { PlanScreen } from "@/components/dashboard/plan/plan-screen";
import { PageSkeleton } from "@/components/dashboard/page-bits";

export default function PlanPage() {
  return (
    <Suspense fallback={<PageSkeleton title="My plan" />}>
      <PlanScreen />
    </Suspense>
  );
}
