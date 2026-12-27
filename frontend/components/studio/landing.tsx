"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSession } from "@/lib/session";
import { BookStack } from "./brand";
import { StudioPublicHeader } from "./header";
import { chip, pillDark, pillOutline, pillPanel, studioCard } from "./styles";

const SAMPLE = "/login#sample-students";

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

const DIFFERENCES = [
  { title: "Your language, by voice", text: "Ask out loud and hear the answer in Hindi, Tamil, Bengali or 7 more Indian languages. Lessons and practice feedback can be translated and read aloud too." },
  { title: "Proof, not streaks", text: "Reading a lesson never marks a skill as done. You master it by passing questions you haven't seen before." },
  { title: "A plan that bends", text: "Tell Manabi you're sick or have exams until Friday. It suggests a lighter week, and nothing changes until you confirm." },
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
              Pick a career goal, find out what you&apos;re missing, and learn it day by day. A skill only counts when you pass questions you have never seen.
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

        <section aria-labelledby="different-heading" className="grid gap-4 lg:grid-cols-12">
          <figure className="flex flex-col justify-center gap-3 rounded-card bg-pastel-lavender p-6 sm:p-8 lg:col-span-5">
            <figcaption className={chip}>Example question in Hindi</figcaption>
            <p lang="hi" className="ml-auto max-w-[85%] rounded-card bg-ink px-4 py-3 text-body-lg text-white">
              अमूर्तन क्या है? एक आसान उदाहरण दो।
            </p>
            <p lang="hi" className="max-w-[92%] rounded-card bg-surface px-4 py-3 text-body-lg">
              अमूर्तन का अर्थ है अंदर की बारीकियाँ छिपाना और केवल ज़रूरी चीज़ें दिखाना। जैसे कॉफ़ी मशीन: आप बटन दबाते हैं और कॉफ़ी मिल जाती है।
            </p>
            <p className="text-body-sm">Asked: what is abstraction? Manabi: hide the details and show only what matters, like a coffee machine button.</p>
          </figure>
          <div className={studioCard + " flex flex-col gap-5 p-6 sm:p-8 lg:col-span-7"}>
            <h2 id="different-heading" className="text-headline">
              Learn it in your language. Prove it before you move on.
            </h2>
            <ul className="flex flex-col gap-4">
              {DIFFERENCES.map((d) => (
                <li key={d.title}>
                  <h3 className="text-headline-sm">{d.title}</h3>
                  <p className="max-w-[62ch] text-graphite">{d.text}</p>
                </li>
              ))}
            </ul>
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
