import type { ReactNode } from "react";
import { BookStack } from "./brand";
import { StudioPublicHeader } from "./header";
import { chip } from "./styles";

const learnerIntro = {
  label: "Adaptive study planner · 10 Indian languages + English",
  title: "An AI tutor you can talk to in your own language.",
  description: "Pick your career goal, take a short starting assessment, and follow a calm daily study plan.",
};

export function StudioAuthLayout({ children, action, intro = learnerIntro }: {
  children: ReactNode;
  action: ReactNode;
  intro?: typeof learnerIntro;
}) {
  return (
    <div className="min-h-dvh">
      <StudioPublicHeader>{action}</StudioPublicHeader>
      <main className="mx-auto grid w-full max-w-[1240px] grid-cols-1 items-start gap-8 px-4 pt-2 pb-12 sm:px-8 lg:grid-cols-12 lg:pt-6">
        <section className="rounded-hero border border-line bg-surface p-6 sm:p-8 lg:order-2 lg:col-span-6">{children}</section>
        <section aria-label="About Manabi" className="flex flex-col gap-4 rounded-hero bg-sage p-6 sm:p-8 lg:sticky lg:top-6 lg:col-span-6">
          <span className={chip + " px-4"}>{intro.label}</span>
          <p className="text-display-sm text-balance lg:text-display">{intro.title}</p>
          <p className="text-body-lg">{intro.description}</p>
          <BookStack className="mx-auto max-lg:hidden" />
        </section>
      </main>
    </div>
  );
}
