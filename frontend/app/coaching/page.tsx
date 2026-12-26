import Link from "next/link";
import { Wordmark } from "@/components/brand/logo-mark";
import { CoachingScreen } from "@/components/dashboard/coaching-screen";

export const metadata = { title: "Guided practice | Manabi" };

export default function CoachingPage() {
  return (
    <div className="min-h-dvh bg-chalk">
      <header className="mx-auto flex max-w-2xl items-center justify-between gap-4 border-b border-line px-4 py-5 sm:px-0">
        <Wordmark />
        <Link href="/dashboard/today" className="text-sm font-bold text-accent-strong underline underline-offset-4">My study plan</Link>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-0 sm:py-10">
        <CoachingScreen />
      </main>
    </div>
  );
}
