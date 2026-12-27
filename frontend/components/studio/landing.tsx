"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSession } from "@/lib/session";
import { BookStack } from "./brand";
import { StudioPublicHeader } from "./header";
import { chip, pillDark, pillOutline, pillPanel, studioCard } from "./styles";

const SAMPLE = "/login#sample-students";
const DEMO_VIDEO = "https://github.com/SwarritSrivastava/Year_End_Hackathon/raw/main/docs/demo.mp4";
const DEMO_DRIVE = "https://drive.google.com/file/d/13C5S7DTEfaAu_Tow_FBGMNADDRDKCnKv/view?usp=sharing";

const PATHS = [
  { name: "Software Developer", text: "Programming, data structures, algorithms and databases.", tone: "bg-pastel-rose" },
  { name: "Data Scientist / ML Engineer", text: "Python, probability, linear algebra and core ML models.", tone: "bg-pastel-peach" },
  { name: "Data Analyst", text: "SQL, statistics, programming and clear reporting.", tone: "bg-pastel-lavender" },
  { name: "Scientific Computing & Research", text: "Calculus, numerical methods and simulations.", tone: "bg-pastel-mint" },
];

const STEPS = [
  { title: "Assess", text: "A short adaptive test finds what you already know — and where the gaps are — skill by skill." },
  { title: "Plan", text: "Missing skills are ordered basics-first into a calm day-by-day plan that fits the hours you actually have." },
  { title: "Practise & ask", text: "Lessons, practice questions and a tutor you can talk to by voice in Hindi, Tamil, Bengali and 8 more languages." },
  { title: "Prove it", text: "A skill only counts as mastered after a check on questions you have never seen — not on practice scores." },
];

const SHOTS = [
  { src: "/screenshots/ask-in-hindi.jpg", alt: "Ask Manabi answering a question in Hindi, with lesson sources cited", caption: "Ask Manabi answers in Hindi, grounded in the app's own lessons." },
  { src: "/screenshots/study-plan.jpg", alt: "A Manabi study plan showing the ordered skill path and topic tests", caption: "The study plan: ordered skills first, then topic tests that update mastery." },
];

const PRODUCTS = [
  "Sarvam 105B", "Token Factory", "Saaras", "Bulbul", "Mayura Translate", "Sarvam Prism",
  "Dictate", "Document AI", "Voice Agents", "Content Studio", "Managed Agents",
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
    <div className="min-h-dvh">
      <StudioPublicHeader>
        <Link href={SAMPLE} className={pillPanel + " max-lg:hidden"}>
          Reviewing Manabi? Try a sample student
        </Link>
        <Link href="/login" className={pillOutline}>
          Sign in
        </Link>
        <Link href="/signup" className={pillDark + " px-6 max-sm:hidden"}>
          Create your plan
        </Link>
      </StudioPublicHeader>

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

        <section aria-labelledby="how-heading" className="flex flex-col gap-4">
          <h2 id="how-heading" className="text-headline">
            Assess. Plan. Practise. Prove it.
          </h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className={studioCard + " flex flex-col gap-1 p-6"}>
                <span className={chip}>Step {i + 1}</span>
                <h3 className="text-headline-sm">{s.title}</h3>
                <p className="text-body-sm text-graphite">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="demo-heading" className="flex flex-col gap-4">
          <h2 id="demo-heading" className="text-headline">
            Watch it teach, in Hindi, by voice
          </h2>
          <video
            src={DEMO_VIDEO}
            controls
            muted
            playsInline
            preload="metadata"
            poster="/screenshots/ask-in-hindi.jpg"
            className={studioCard + " aspect-video w-full object-cover"}
          />
          <p className="text-body-sm text-graphite">
            A 78-second walkthrough: a sample student asks Manabi a question in Hindi, hears the spoken answer, then opens the study plan.{" "}
            <a href={DEMO_DRIVE} target="_blank" rel="noreferrer" className="font-bold text-accent underline">
              Watch on Google Drive
            </a>{" "}
            if the player above does not load.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {SHOTS.map((shot) => (
              <figure key={shot.src} className={studioCard + " overflow-hidden"}>
                <Image src={shot.src} alt={shot.alt} width={1100} height={688} className="h-auto w-full" />
                <figcaption className="p-4 text-body-sm text-graphite">{shot.caption}</figcaption>
              </figure>
            ))}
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

        <section aria-labelledby="trust-heading" className={studioCard + " flex flex-col gap-3 p-6 sm:p-8"}>
          <h2 id="trust-heading" className="text-headline">
            The AI suggests. Your answers decide.
          </h2>
          <p className="max-w-[68ch] text-body-lg">
            Manabi can explain, translate, speak and propose a gentler week when life gets busy — but it never marks you mastered. Skill levels come only from your tested answers, and any plan change is shown to you before it applies.
          </p>
          <p className="text-label text-graphite">Built on 11 Sarvam products</p>
          <ul className="flex flex-wrap gap-2">
            {PRODUCTS.map((p) => (
              <li key={p} className={chip + " border border-line px-3 py-1.5"}>
                {p}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 pt-2">
            <Link href={SAMPLE} className={pillDark}>
              Try a sample student — no account needed
            </Link>
            <Link href="/signup" className={pillOutline}>
              Create your plan
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
