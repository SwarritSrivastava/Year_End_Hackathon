"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSession } from "@/lib/session";
import { BookStack, StudioWordmark } from "./brand";
import { chip, pillDark, pillOutline, pillPanel } from "./styles";

const SAMPLE = "/login#sample-students";

const PATHS = [
  { name: "Software Developer", text: "Programming, data structures, algorithms and databases.", tone: "bg-pastel-rose" },
  { name: "Data Scientist / ML Engineer", text: "Python, probability, linear algebra and core ML models.", tone: "bg-pastel-peach" },
  { name: "Data Analyst", text: "SQL, statistics, programming and clear reporting.", tone: "bg-pastel-lavender" },
  { name: "Scientific Computing & Research", text: "Calculus, numerical methods and simulations.", tone: "bg-pastel-mint" },
];

export function Landing() {
  const router = useRouter();
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    if (getSession()) router.replace("/dashboard");
    else setSignedOut(true);
  }, [router]);

  if (!signedOut) return null;
  return (
    <div className="studio studio-page min-h-dvh">
      <header className="mx-auto flex min-h-20 w-full max-w-[1240px] flex-wrap items-center justify-between gap-x-2 gap-y-3 px-4 py-3 sm:px-8 lg:py-0">
        <StudioWordmark />
        <nav aria-label="Account" className="flex flex-wrap items-center gap-2">
          <Link href={SAMPLE} className={pillPanel + " max-lg:hidden"}>
            Reviewing Manabi? Try a sample student
          </Link>
          <Link href="/login" className={pillOutline}>
            Sign in
          </Link>
          <Link href="/signup" className={pillDark + " px-6 max-sm:hidden"}>
            Create your plan
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-8 px-4 py-6 sm:px-8">
        <section className="grid items-center gap-8 rounded-hero bg-sage p-6 sm:p-8 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-7">
            <span className={chip + " px-4"}>Adaptive study planner · 10 Indian languages + English</span>
            <h1 className="text-display-sm text-balance sm:text-display">An AI tutor you can talk to in your own language.</h1>
            <p className="max-w-[54ch] text-body-lg">
              Pick your career goal, take a short starting assessment, and follow a calm daily study plan. Ask questions by voice or text in Hindi, Tamil, Bengali, Telugu, and more.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link href="/signup" className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 text-label-lg text-white hover:bg-accent-strong">
                Create your plan
              </Link>
              <Link href={SAMPLE} className="inline-flex min-h-12 items-center rounded-full bg-surface px-6 py-2 text-label-lg hover:bg-panel">
                Reviewing Manabi? Open sample student
              </Link>
            </div>
          </div>
          <div className="flex items-center justify-center lg:col-span-5">
            <BookStack className="max-lg:max-w-[240px]" />
          </div>
        </section>

        <section aria-labelledby="paths-heading" className="flex flex-col gap-4">
          <h2 id="paths-heading" className="text-headline">
            Four beginner-friendly career paths
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PATHS.map((p, i) => (
              <li key={p.name} className={"flex flex-col gap-1 rounded-card p-6 " + p.tone}>
                <span className={chip}>Path {i + 1}</span>
                <h3 className="mt-2 text-headline-sm">{p.name}</h3>
                <p className="text-body-sm">{p.text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
