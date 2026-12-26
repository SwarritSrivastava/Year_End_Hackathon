"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getSession } from "@/lib/session";
import { BookStack, StudioWordmark } from "@/components/studio/brand";
import { chip, pillDark, pillOutline } from "@/components/studio/styles";

export function LoginLanding({ children, signup = false }: { children: React.ReactNode; signup?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (getSession()) router.replace("/dashboard");
  }, [router]);
  return (
    <div className="studio studio-page min-h-dvh">
      <header className="mx-auto flex h-20 w-full max-w-[1240px] items-center justify-between gap-2 px-4 sm:px-8">
        <Link href="/" className="rounded-field">
          <StudioWordmark />
        </Link>
        {signup ? (
          <Link href="/login" className={pillOutline}>
            Sign in
          </Link>
        ) : (
          <Link href="/signup" className={pillDark + " px-6"}>
            Create your plan
          </Link>
        )}
      </header>
      <main className="mx-auto grid w-full grid-cols-1 max-w-[1240px] items-start gap-8 px-4 pt-2 pb-12 sm:px-8 lg:grid-cols-12 lg:pt-6">
        <section className="rounded-hero border border-line bg-surface p-6 sm:p-8 lg:order-2 lg:col-span-6">{children}</section>
        <section aria-label="About Manabi" className="flex flex-col gap-4 rounded-hero bg-sage p-6 sm:p-8 lg:sticky lg:top-6 lg:col-span-6">
          <span className={chip + " px-4"}>Adaptive study planner · 10 Indian languages + English</span>
          <p className="text-display-sm text-balance lg:text-display">An AI tutor you can talk to in your own language.</p>
          <p className="text-body-lg">Pick your career goal, take a short starting assessment, and follow a calm daily study plan.</p>
          <BookStack className="mx-auto max-lg:hidden" />
        </section>
      </main>
    </div>
  );
}
