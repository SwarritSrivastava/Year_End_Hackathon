import Link from "next/link";
import { StudioHeader } from "@/components/studio/header";
import { pillOutline } from "@/components/studio/styles";
import { CoachingScreen } from "@/components/dashboard/coaching-screen";

export const metadata = { title: "Guided practice | Manabi" };

export default function CoachingPage() {
  return (
    <div className="min-h-dvh bg-chalk">
      <StudioHeader>
        <Link href="/dashboard/today" className={pillOutline}>My study plan</Link>
      </StudioHeader>
      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
        <CoachingScreen />
      </main>
    </div>
  );
}
