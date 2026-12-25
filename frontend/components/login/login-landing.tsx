"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSession } from "@/lib/session";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/brand/logo-mark";
import { LOOP_ICONS, SCENE_SVG } from "./login-art";

const ANY = "whatever you aim for";
const GOALS = [
  "a data science role", "a software role", ANY,
  "an analyst job", "a research career", ANY,
];
const LOOP: [string, string][] = [
  ["Find your gaps", "A short test shows what you already know."],
  ["Get your plan", "The skills you need, in the order that works."],
  ["Learn what you need", "Short lessons and the best free resources."],
  ["Practise every week", "Questions on each topic, then a quick test."],
  ["Stay on track", "Exams or a bad week? Your plan adjusts."],
  ["Prove you are ready", "Skill checks show when you reach your goal."],
];

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function DotGrid() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const host = cv?.parentElement;
    const ctx = cv?.getContext("2d");
    if (!cv || !host || !ctx) return;
    let cx = -999;
    let cy = -999;
    let W = 0;
    let H = 0;
    let vel = 0;
    let lastY = window.scrollY;
    let raf = 0;
    const g = 26;
    const paint = () => {
      raf = 0;
      const r = host.getBoundingClientRect();
      const mx = cx - r.left;
      const my = cy - r.top;
      const drift = (window.scrollY * 0.35) % g;
      ctx.clearRect(0, 0, W, H);
      for (let y = g / 2 + drift - g; y < H + g; y += g)
        for (let x = g / 2; x < W; x += g) {
          const d = Math.hypot(x - mx, y - my);
          const k = Math.max(0, 1 - d / 130);
          const ox = k ? ((x - mx) / d) * k * 6 : 0;
          const oy = k ? ((y - my) / d) * k * 6 : 0;
          const w = vel * (0.5 + 0.5 * Math.sin((y - window.scrollY * 0.8) / 60 + x / 140));
          const red = Math.max(k, w * 0.55);
          ctx.fillStyle = red > 0.02 ? `rgba(211,47,47,${0.2 + red * 0.8})` : "#dcdcdc";
          ctx.beginPath();
          ctx.arc(x + ox, y + oy, 1.5 + k * 1.2 + w * 0.9, 0, 7);
          ctx.fill();
        }
      if (vel > 0.01) {
        vel *= 0.9;
        raf = requestAnimationFrame(paint);
      } else vel = 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const size = () => {
      const r = host.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      W = r.width;
      H = r.height;
      cv.width = W * dpr;
      cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint();
    };
    const ro = new ResizeObserver(size);
    ro.observe(host);
    const move = (e: PointerEvent) => {
      cx = e.clientX;
      cy = e.clientY;
      kick();
    };
    const leave = () => {
      cx = cy = -999;
      kick();
    };
    const scroll = () => {
      const y = window.scrollY;
      vel = Math.min(1, vel + Math.abs(y - lastY) / 120);
      lastY = y;
      kick();
    };
    if (!reduced()) {
      host.addEventListener("pointermove", move);
      host.addEventListener("pointerleave", leave);
      window.addEventListener("scroll", scroll, { passive: true });
    }
    return () => {
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
      window.removeEventListener("scroll", scroll);
    };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 block size-full" />;
}

function RotatingGoal() {
  const [i, setI] = useState(0);
  const [out, setOut] = useState(false);
  useEffect(() => {
    if (reduced()) return;
    let t: ReturnType<typeof setTimeout>;
    let k = 0;
    const next = () => {
      t = setTimeout(() => {
        setOut(true);
        t = setTimeout(() => {
          k = (k + 1) % GOALS.length;
          setI(k);
          setOut(false);
          next();
        }, 250);
      }, GOALS[k] === ANY ? 1800 : 850);
    };
    next();
    return () => clearTimeout(t);
  }, []);
  return (
    <span className="inline-flex h-[1.18em] items-start overflow-hidden rounded-[12px] bg-accent px-[0.28em] align-bottom text-white">
      <span
        aria-live="off"
        className="block leading-[1.18em] transition-all duration-[250ms] ease-out"
        style={{ transform: out ? "translateY(-110%)" : "translateY(0)", opacity: out ? 0 : 1 }}
      >
        {GOALS[i]}
      </span>
    </span>
  );
}

export function LoginLanding({ children, signup = false }: { children: React.ReactNode; signup?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (getSession()) router.replace("/dashboard");
  }, [router]);
  return (
    <div className="relative min-h-dvh overflow-x-clip bg-chalk">
      <DotGrid />
      <div className="relative mx-auto max-w-[78rem] px-4 sm:px-8 lg:px-14">
        <header className="flex items-center justify-between gap-3 pt-6">
          <Wordmark />
          <Link href={signup ? "/login" : "/signup"} className="text-[0.9375rem] font-bold underline underline-offset-4">
            {signup ? "Have an account? Sign in" : "New here? Create your plan"}
          </Link>
        </header>

        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-16">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <div className="select-none [-webkit-user-select:none]" onMouseDown={(e) => { if (e.detail > 1) e.preventDefault(); }}>
              <h1 className="cursor-default text-[clamp(2rem,4.2vw,3.125rem)] leading-[1.05] font-extrabold tracking-tight">
                <span className="sr-only">A study plan for any goal</span>
                <span aria-hidden>
                  A study plan for
                  <br />
                  <RotatingGoal />
                </span>
              </h1>
              <p className="mt-4 max-w-[46ch] text-[1.0625rem] text-graphite">
                Pick a goal. Manabi finds your skill gaps, puts the skills in the right order and adapts your plan every week as you learn.
              </p>
              <p className="mt-2 text-sm font-bold text-graphite">Ask by text or voice in 10 Indian languages and English.</p>
              <div className="relative mt-5 hidden max-w-[37.5rem] lg:block">
                <div dangerouslySetInnerHTML={{ __html: SCENE_SVG }} />
                <div
                  aria-hidden
                  className="absolute top-0 left-[31%] flex gap-[5px] rounded-[14px_14px_14px_4px] bg-accent px-3.5 py-3 motion-safe:animate-[lb-bob_5s_ease-in-out_infinite]"
                >
                  <i className="size-[7px] rounded-full bg-white" />
                  <i className="size-[7px] rounded-full bg-white" />
                  <i className="size-[7px] rounded-full bg-white" />
                </div>
              </div>
            </div>

          </div>

          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-stretch">
            <div className="rounded-[18px] border border-rule bg-surface px-5 py-6 sm:px-8 lg:sticky lg:top-6">{children}</div>
          </div>

          <section aria-labelledby="how-heading" className="min-w-0 border-t border-rule pt-12 pb-6 lg:col-start-1 lg:row-start-2 lg:mt-6">
            <h2 id="how-heading" className="text-[1.625rem] font-extrabold tracking-tight">
              How Manabi works
            </h2>
            <p className="mt-2 max-w-[48ch] text-graphite">From your first test to the day you are ready, every week planned around your goal.</p>
            <ol className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2">
              {LOOP.map(([label, sub], i) => (
                <li key={label} className="flex items-start gap-4">
                  <span
                    aria-hidden
                    className={
                      "grid size-12 shrink-0 place-items-center rounded-full border-2 border-accent [&_svg]:size-6 " +
                      (i === LOOP.length - 1 ? "bg-accent text-white" : i === 3 || i === 4 ? "bg-accent-wash text-accent" : "bg-surface text-accent")
                    }
                    dangerouslySetInnerHTML={{ __html: LOOP_ICONS[i] ?? "" }}
                  />
                  <span className="pt-0.5">
                    <span className="block text-[1rem] leading-tight font-bold">
                      <span className="text-graphite">{i + 1}. </span>
                      {label}
                    </span>
                    <span className="mt-1 block text-[0.9375rem] text-graphite">{sub}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-rule py-6 text-[0.875rem] text-graphite">
          <span>© 2026 Manabi</span>
          <Link href={signup ? "/login" : "/signup"} className="font-bold text-ink underline underline-offset-4">
            {signup ? "Sign in" : "Create your plan"}
          </Link>
        </footer>
      </div>
    </div>
  );
}
