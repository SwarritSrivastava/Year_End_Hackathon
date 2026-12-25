import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/logo-mark";
import { StudyScene } from "./study-scene";

export function AuthShell({ headingId, children }: { headingId: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section aria-labelledby={headingId} className="flex items-center px-4 py-10 sm:px-8 lg:py-16">
        <div className="mx-auto w-full max-w-[25rem]">
          <Wordmark />
          <div className="mt-14">{children}</div>
        </div>
      </section>
      <BrandPanel />
    </main>
  );
}

function BrandPanel() {
  return (
    <section
      aria-labelledby="welcome-heading"
      className="relative flex flex-col overflow-hidden rounded-t-[2rem] bg-accent px-6 pt-10 pb-12 text-white sm:px-10 lg:sticky lg:top-0 lg:h-dvh lg:self-start lg:justify-between lg:gap-8 lg:rounded-t-none lg:rounded-tl-[2.5rem] lg:px-16 lg:py-14 [@media(min-width:1024px)_and_(max-height:700px)]:py-10"
    >
      <StudyScene className="lg:my-auto lg:max-h-[58dvh] lg:max-w-[min(34rem,calc(58dvh*1.2))]" />

      <div className="relative mt-10 max-w-[32rem] lg:mt-0">
        <h2 id="welcome-heading" className="text-[1.75rem] font-extrabold leading-tight tracking-tight lg:text-[2rem]">
          Welcome to Learning Buddy
        </h2>
        <p className="mt-3 text-white">
          Tell us what you&apos;re aiming for. We work out the skills it needs, test what you already know, and give you a path you can follow day by day.
        </p>
      </div>
    </section>
  );
}

export function AuthDone({
  headingId,
  title,
  message,
  onBack,
  backLabel,
}: {
  headingId: string;
  title: string;
  message: string;
  onBack: () => void;
  backLabel: string;
}) {
  return (
    <div role="status">
      <h1 id={headingId} className="text-[2rem] font-extrabold leading-tight tracking-tight">
        {title}
      </h1>
      <p className="mt-3 text-graphite">{message}</p>
      <button
        type="button"
        onClick={onBack}
        className="mt-6 font-bold text-accent underline underline-offset-4 hover:text-accent-strong"
      >
        {backLabel}
      </button>
    </div>
  );
}
