"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SettingsSymbol, TranslateSymbol } from "@/components/ui/symbols";
import { pillDark, roundButton } from "@/components/studio/styles";
import { LANGUAGES, htmlLang, loadLanguage, type LanguageCode } from "@/lib/languages";
import { useDashboard } from "./context";
import { pct } from "./format";

export function ProfileHeader() {
  const { data } = useDashboard();
  const o = data.overview;
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-pastel-lavender text-headline-sm">
          {Array.from(o.name.trim())[0]?.toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-headline-sm">{o.name}</p>
          <p className="text-body-sm text-graphite">{o.goal_name} path</p>
        </div>
      </div>
      <Link href="/dashboard/goal" aria-label="Goal, study time and sign out" title="Goal, study time and sign out" className={roundButton}>
        <SettingsSymbol className="size-[18px]" />
      </Link>
    </div>
  );
}

export function PathProgress() {
  const { data } = useDashboard();
  const { path, readiness } = data.plan.plan;
  const ready = path.filter((s) => s.status === "done").length;
  return (
    <Link href="/dashboard/progress" className="flex items-center justify-between gap-2 rounded-panel border border-line bg-surface p-4 hover:border-rule">
      <span>
        <span className="block text-label-sm text-graphite">Skill path progress</span>
        <span className="block text-headline tabular-nums">
          {ready} of {path.length} skills ready
        </span>
      </span>
      <span className="shrink-0 rounded-full bg-sage-container px-2 py-1 text-label-sm text-on-sage tabular-nums" title="How ready you are for this goal">
        {pct(readiness)} ready
      </span>
    </Link>
  );
}

export function AskCard() {
  const { chatOpen, openChat, screen } = useDashboard();
  const [code, setCode] = useState<LanguageCode>("en-IN");
  useEffect(() => setCode(loadLanguage()), [chatOpen]);
  const language = LANGUAGES.find((l) => l.code === code)!;
  const question = screen.suggestions[0];
  return (
    <section aria-labelledby="ask-card" className="flex flex-col gap-2 rounded-panel border border-sage bg-sage-container p-4 text-on-sage">
      <div className="flex items-center justify-between gap-2">
        <h2 id="ask-card" className="flex items-center gap-1 text-headline-sm">
          <TranslateSymbol className="size-[18px]" />
          Ask Manabi
        </h2>
        <span className="text-label-sm">
          {language.name}
          {language.name !== language.label && (
            <>
              {" · "}
              <span lang={htmlLang(code)}>{language.label}</span>
            </>
          )}
        </span>
      </div>
      {question && (
        <button type="button" onClick={() => openChat(question)} aria-controls="buddy-panel" className="rounded-field border border-line bg-surface p-2 text-left text-indic hover:border-sage">
          {question}
        </button>
      )}
      <button type="button" onClick={() => openChat()} aria-controls="buddy-panel" className={pillDark + " w-full"}>
        Open Ask Manabi
      </button>
    </section>
  );
}
