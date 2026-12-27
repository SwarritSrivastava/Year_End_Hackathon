"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, chatApi } from "@/lib/api";
import type { BuddyActResult, BuddyMemory, BuddyPage, BuddyProposal, ChatSource } from "@/lib/api/dashboard-types";
import { CloseSymbol, ExpandMoreSymbol, SendSymbol, TranslateSymbol } from "@/components/ui/symbols";
import { ProposalCard } from "@/components/studio/proposal-card";
import { pillDark, roundButton } from "@/components/studio/styles";
import { BuddyMarkdown } from "./buddy-markdown";
import { useDashboard } from "./context";
import { ListenButton } from "./listen-button";
import { VoiceInput, type VoiceState } from "./voice-input";
import { LiveTutor } from "./live-tutor";
import { LANGUAGES, htmlLang, languageOption, isLanguage, loadLanguage, saveLanguage, type LanguageCode } from "@/lib/languages";

type ProposalState = "open" | "running" | "done" | "dismissed";
type Msg =
  | { role: "you"; text: string; language?: LanguageCode; voice?: boolean }
  | {
      role: "buddy";
      text: string;
      sources?: ChatSource[];
      proposal?: BuddyProposal | null;
      proposalState?: ProposalState;
      navigate?: { page: BuddyPage; label: string } | null;
      remembered?: string[];
      language?: LanguageCode;
      untranslated?: boolean;
    }
  | { role: "result"; result: BuddyActResult }
  | { role: "error"; text: string; retry: string };

const PAGE_PATH: Record<BuddyPage, string> = {
  today: "/dashboard/today",
  plan: "/dashboard/plan",
  plan_week: "/dashboard/plan?view=week",
  plan_path: "/dashboard/plan",
  plan_changes: "/dashboard/plan?view=changes",
  progress: "/dashboard/progress",
  goal: "/dashboard/goal",
};

const CAN_DO = ["Change my study hours", "Change my goal", "I have exams next week", "Why did my plan change?"];

const DOCKED = "(min-width: 80rem)";
const named = (code: LanguageCode | undefined) => LANGUAGES.find((l) => l.code === (code ?? "en-IN"))!;
const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
const suggestion = "min-h-10 rounded-full border border-line bg-surface px-4 py-2 text-left text-body-sm hover:bg-panel-hover disabled:opacity-60";

const SAVE_MAX = 40;
const saveKey = (studentId: string) => `lb-buddy-chat:${studentId}`;

function loadSaved(studentId: string): { conversation: string | null; msgs: Msg[] } {
  try {
    const raw = sessionStorage.getItem(saveKey(studentId));
    const v = raw ? JSON.parse(raw) : null;
    if (v && Array.isArray(v.msgs)) return { conversation: typeof v.conversation === "string" ? v.conversation : null, msgs: v.msgs };
  } catch {
  }
  return { conversation: null, msgs: [] };
}

const SLOW_MS = 8000;

export function BuddyPanel() {
  const { studentId, data, screen, chatOpen, closeChat, takeDraftQuestion, setPlan, reload, setPending } = useDashboard();
  const router = useRouter();
  const [memory, setMemory] = useState<BuddyMemory | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [language, setLanguage] = useState<LanguageCode>("en-IN");
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [voice, setVoice] = useState<{ state: VoiceState; seconds: number }>({ state: "idle", seconds: 0 });
  const [transcript, setTranscript] = useState(false);
  const [conversation, setConversation] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const sendRef = useRef<(q: string) => Promise<void>>(async () => {});
  const [shown, setShown] = useState(chatOpen);
  useEffect(() => {
    if (chatOpen) setShown(true);
    else if (shown) {
      const t = setTimeout(() => setShown(false), 250);
      return () => clearTimeout(t);
    }
  }, [chatOpen, shown]);
  const restored = useRef(false);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    setLanguage(loadLanguage());
    const saved = loadSaved(studentId);
    if (saved.msgs.length) {
      setMsgs(saved.msgs);
      setConversation(saved.conversation);
    }
  }, [studentId]);

  useEffect(() => {
    if (!restored.current) return;
    try {
      const keep = msgs.filter((m) => m.role !== "error").slice(-SAVE_MAX);
      sessionStorage.setItem(saveKey(studentId), JSON.stringify({ conversation, msgs: keep }));
    } catch {
    }
  }, [msgs, conversation, studentId]);

  useEffect(() => {
    if (!chatOpen) return;
    const q = takeDraftQuestion();
    if (q?.send) void sendRef.current(q.text);
    else if (q) setText(q.text);
    const t = setTimeout(() => input.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeChat();
    const onPointer = (e: PointerEvent) => {
      if (e.button !== 0 || window.matchMedia(DOCKED).matches) return;
      const target = e.target as Element | null;
      if (!target || panel.current?.contains(target)) return;
      if (target.closest?.('[aria-controls="buddy-panel"]')) return;
      closeChat();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [chatOpen, takeDraftQuestion, closeChat]);

  useEffect(() => {
    if (!chatOpen || memory) return;
    let live = true;
    chatApi
      .memory(studentId)
      .then((m) => live && setMemory(m))
      .catch(() => live && setMemory({ lines: [], facts: [] }));
    return () => {
      live = false;
    };
  }, [chatOpen, memory, studentId]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [msgs, busy]);

  const o = data.overview;
  const context = [
    `screen: ${screen.screen}`,
    `student: ${o.name}, ${o.hours_per_week} h/week`,
    `goal: ${o.goal_name}`,
    `readiness: ${Math.round(data.plan.plan.readiness * 100)}% (plan version ${data.plan.version})`,
    screen.facts,
  ]
    .filter(Boolean)
    .join("\n");

  async function send(q: string) {
    const message = q.trim();
    if (!message || busy) return;
    setMsgs((m) => [...m.filter((x) => x.role !== "error"), { role: "you", text: message, language, voice: transcript && message === text.trim() }]);
    setText("");
    setTranscript(false);
    setVoiceNote(null);
    setBusy(true);
    setSlow(false);
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    try {
      const r = await chatApi.ask(studentId, { message, context, conversation_id: conversation, language });
      setConversation(r.conversation_id);
      setMsgs((m) => [
        ...m,
        {
          role: "buddy",
          text: r.reply,
          sources: r.sources ?? [],
          proposal: r.proposal ?? null,
          proposalState: r.proposal ? "open" : undefined,
          navigate: r.navigate ?? null,
          remembered: r.remembered ?? [],
          language: isLanguage(r.language) ? r.language : "en-IN",
          untranslated: r.translated === false,
        },
      ]);
    } catch (e) {
      const down = e instanceof ApiError && (e.status === 503 || e.status === 504 || e.status === 0);
      setMsgs((m) => [
        ...m,
        {
          role: "error",
          retry: message,
          text: down
            ? "Manabi can’t answer right now. Your plan and tasks still work. Try again in a minute."
            : e instanceof Error
              ? e.message
              : "Something went wrong.",
        },
      ]);
    } finally {
      clearTimeout(timer);
      setBusy(false);
      setSlow(false);
    }
  }

  sendRef.current = send;

  const pickLanguage = (code: LanguageCode) => {
    setLanguage(code);
    saveLanguage(code);
  };

  const addTranscript = (heard: string, spoken: LanguageCode) => {
    setText((t) => (t.trim() ? `${t.trim()} ${heard}` : heard).slice(0, 2000));
    if (spoken !== language) pickLanguage(spoken);
    setTranscript(true);
    setVoiceNote(null);
    input.current?.focus();
  };

  const setProposalState = (index: number, state: ProposalState) =>
    setMsgs((m) => m.map((x, i) => (i === index && x.role === "buddy" ? { ...x, proposalState: state } : x)));

  async function act(proposal: BuddyProposal, index: number): Promise<BuddyActResult> {
    setProposalState(index, "running");
    setBusy(true);
    let result: BuddyActResult;
    try {
      result = await chatApi.act(studentId, { proposal, conversation_id: conversation, language });
      if (result.plan) setPlan(result.plan);
      else reload();
      setProposalState(index, "done");
    } catch (e) {
      setProposalState(index, "open");
      result = { status: "refused", title: "Not done", lines: [e instanceof Error ? e.message : "Something went wrong."] };
    } finally {
      setBusy(false);
    }
    setMsgs((m) => [...m, { role: "result", result }]);
    return result;
  }

  const actRef = useRef(act);
  useEffect(() => {
    actRef.current = act;
  });
  useEffect(() => {
    const index = msgs.findLastIndex((m) => m.role === "buddy" && !!m.proposal);
    const m = msgs[index];
    if (m?.role !== "buddy" || !m.proposal || (m.proposalState !== "open" && m.proposalState !== "running")) {
      setPending(null);
      return;
    }
    const proposal = m.proposal;
    setPending({
      proposal,
      busy: busy || m.proposalState === "running",
      confirm: () => actRef.current(proposal, index),
      dismiss: () => setMsgs((all) => all.map((x, i) => (i === index && x.role === "buddy" ? { ...x, proposalState: "dismissed" } : x))),
    });
  }, [msgs, busy, setPending]);

  const openPage = (page: BuddyPage) => {
    router.push(PAGE_PATH[page]);
    if (!window.matchMedia(DOCKED).matches) closeChat();
  };

  if (!shown) return null;
  const firstName = o.name.split(" ")[0];
  const topic = screen.topic ?? data.plan.plan.path.find((s) => s.status === "now")?.name ?? o.goal_name;
  const voiceStatus =
    voice.state === "recording"
      ? { text: `Recording (${clock(voice.seconds)})`, tone: "bg-danger-wash text-danger" }
      : voice.state === "sending"
        ? { text: "Transcribing", tone: "bg-panel text-graphite" }
        : transcript && text.trim()
          ? { text: "Editable", tone: "bg-ink text-white" }
          : null;

  return (
    <>
      <button
        type="button"
        data-buddy-backdrop
        aria-label="Close Ask Manabi"
        tabIndex={-1}
        onClick={closeChat}
        className={`fixed inset-0 z-30 bg-ink/25 xl:hidden ${chatOpen ? "lb-fade-in" : "lb-fade-out"}`}
      />
      <aside
        ref={panel}
        id="buddy-panel"
        aria-label="Ask Manabi"
        className={`fixed top-0 right-0 z-40 flex h-dvh w-full flex-col border-line bg-chalk sm:w-[440px] sm:border-l xl:sticky xl:z-10 xl:shrink-0 ${chatOpen ? "lb-drawer-in" : "lb-drawer-out xl:hidden"}`}
      >
        <div className="flex shrink-0 flex-col gap-2 border-b border-line bg-panel p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-headline">Ask Manabi</h2>
              <p className="truncate text-body-sm text-graphite">{topic}</p>
            </div>
            <button type="button" onClick={closeChat} aria-label="Close Ask Manabi" className={roundButton}>
              <CloseSymbol />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1">
              <TranslateSymbol className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-graphite" />
              <label htmlFor="buddy-language" className="sr-only">
                Tutor language
              </label>
              <select
                id="buddy-language"
                value={language}
                onChange={(e) => isLanguage(e.target.value) && pickLanguage(e.target.value)}
                className="min-h-11 w-full appearance-none rounded-full border border-line bg-surface pr-10 pl-12 text-label"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} lang={htmlLang(l.code)}>
                    {languageOption(l)}
                  </option>
                ))}
              </select>
              <ExpandMoreSymbol className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-graphite" />
            </div>
            {chatOpen && <LiveTutor key={studentId} />}
          </div>
        </div>

        <div ref={log} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-panel p-4 sm:p-6" aria-live="polite">
          {msgs.length === 0 && memory && memory.lines.length > 0 && (
            <div className="rounded-panel border border-line bg-surface p-4">
              <p className="text-label-sm text-graphite">Since last time</p>
              <ul className="mt-1 space-y-1 text-body-sm">
                {memory.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          )}
          {screen.suggestions.length > 0 && (
            <ul aria-label="Try asking" className="flex flex-wrap gap-1">
              {screen.suggestions.map((q) => (
                <li key={q}>
                  <button type="button" disabled={busy} onClick={() => void send(q)} className={suggestion}>
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {msgs.length === 0 && (
            <div>
              <p id="can-do" className="text-label-sm text-graphite">
                I can also change your plan
              </p>
              <ul aria-labelledby="can-do" className="mt-2 flex flex-wrap gap-1">
                {CAN_DO.map((q) => (
                  <li key={q}>
                    <button
                      type="button"
                      onClick={() => {
                        setText(q);
                        input.current?.focus();
                      }}
                      className={suggestion}
                    >
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {msgs.map((m, i) =>
            m.role === "you" ? (
              <div key={i} className="max-w-[90%] self-end rounded-panel bg-pastel-rose p-4">
                <p className="mb-1 text-label-sm">
                  {firstName} ({m.voice ? "Voice · " : ""}
                  {named(m.language).name})
                </p>
                <p dir="auto" lang={m.language ? htmlLang(m.language) : undefined} className="text-indic break-words whitespace-pre-wrap">
                  {m.text}
                </p>
              </div>
            ) : m.role === "buddy" ? (
              <div key={i} className="flex flex-col gap-4">
                <article className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex min-h-10 items-center text-label-sm text-graphite">
                      <span>
                        Manabi Tutor · <span lang={htmlLang(m.language ?? "en-IN")}>{named(m.language).label}</span>
                      </span>
                    </span>
                    <ListenButton pill studentId={studentId} text={m.text} language={m.language ?? "en-IN"} />
                  </div>
                  <div lang={m.language ? htmlLang(m.language) : undefined} className="min-w-0 text-indic break-words">
                    <BuddyMarkdown text={m.text} />
                  </div>
                  {m.untranslated && <p className="text-body-sm text-graphite">Translation is unavailable right now, so this is in English.</p>}
                  {m.navigate && (
                    <button type="button" onClick={() => openPage(m.navigate!.page)} className="w-fit text-label underline underline-offset-4">
                      Open {m.navigate.label} →
                    </button>
                  )}
                  {m.remembered && m.remembered.length > 0 && <p className="text-body-sm text-graphite">Noted for later: {m.remembered.join("; ")}</p>}
                  {m.sources && m.sources.length > 0 && !m.proposal && (
                    <div className="border-t border-line pt-2">
                      <p className="text-label-sm text-graphite">Based on</p>
                      <ul className="mt-1 flex flex-wrap gap-1">
                        {m.sources.map((src) => {
                          const chip = "inline-block rounded-[14px] border border-line bg-chalk px-2 py-1 text-label-sm break-words ";
                          const text = (
                            <>
                              {src.title}
                              <span className="sr-only">
                                {src.detail ? `, ${src.detail}` : ""}
                                {src.type === "lesson" ? " (lesson)" : " (open resource)"}
                              </span>
                            </>
                          );
                          return (
                            <li key={`${src.type}-${src.id}`} title={src.detail} className="min-w-0">
                              {src.type === "lesson" ? (
                                <Link
                                  href={`/dashboard/lesson?topic=${encodeURIComponent(src.id)}`}
                                  onClick={() => {
                                    if (!window.matchMedia(DOCKED).matches) closeChat();
                                  }}
                                  className={chip + "text-info hover:bg-panel-hover"}
                                >
                                  {text}
                                </Link>
                              ) : src.url ? (
                                <a href={src.url} target="_blank" rel="noopener noreferrer" className={chip + "text-info hover:bg-panel-hover"}>
                                  {text}
                                </a>
                              ) : (
                                <span className={chip}>{text}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </article>
                {m.proposal && (m.proposalState === "open" || m.proposalState === "running") && (
                  <ProposalCard
                    proposal={m.proposal}
                    running={m.proposalState === "running"}
                    disabled={busy}
                    onConfirm={() => void act(m.proposal as BuddyProposal, i)}
                    onDismiss={() => setProposalState(i, "dismissed")}
                  />
                )}
              </div>
            ) : m.role === "result" ? (
              <div key={i} className={"rounded-panel p-4 text-body-sm " + (m.result.status === "done" ? "bg-pastel-mint" : "border border-line bg-surface")}>
                <p className="text-label-lg">{m.result.title}</p>
                {m.result.lines.map((l) => (
                  <div key={l} className="mt-1">
                    <BuddyMarkdown text={l} />
                  </div>
                ))}
                {m.result.status === "done" && (
                  <button type="button" onClick={() => openPage("plan_changes")} className="mt-2 text-label underline underline-offset-4">
                    See what changed →
                  </button>
                )}
              </div>
            ) : m.role === "error" ? (
              <div key={i} role="alert" className="rounded-panel border border-danger/30 bg-danger-wash p-4 text-body-sm text-danger">
                <p>{m.text}</p>
                <button type="button" onClick={() => void send(m.retry)} className="mt-1 text-label underline underline-offset-4">
                  Try again
                </button>
              </div>
            ) : null,
          )}
          {busy && (
            <div role="status" className="flex items-center gap-3 text-body-sm text-graphite">
              <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-rule border-t-ink" />
              {slow ? "Taking longer than usual…" : "Thinking…"}
            </div>
          )}
        </div>

        <form
          className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          <div role="status" className="empty:hidden">
            {voiceStatus && <span className={"inline-block rounded-full px-2 py-1 text-label-sm tabular-nums " + voiceStatus.tone}>{voiceStatus.text}</span>}
          </div>
          {voiceNote && (
            <p role="alert" className="text-body-sm text-danger">
              {voiceNote}
            </p>
          )}
          <label htmlFor="buddy-q" className="text-label-sm text-graphite">
            {transcript && text.trim() ? "Review transcript before sending" : "Your question"}
          </label>
          <textarea
            id="buddy-q"
            lang={htmlLang(language)}
            dir="auto"
            ref={input}
            rows={2}
            maxLength={2000}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!e.target.value.trim()) setTranscript(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(text);
              }
            }}
            placeholder="Type or speak"
            className="block max-h-40 min-h-[70px] w-full resize-y rounded-field border border-rule bg-chalk p-2 text-indic max-sm:text-base focus:border-ink focus:ring-2 focus:ring-ink/20 focus:outline-none focus-visible:outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            <VoiceInput
              studentId={studentId}
              language={language}
              disabled={busy}
              onText={addTranscript}
              onError={setVoiceNote}
              onState={(state, seconds) => {
                setVoice({ state, seconds });
                if (state === "starting") setVoiceNote(null);
              }}
            />
            <button type="submit" disabled={busy || !text.trim()} className={pillDark + " px-6"}>
              Send
              <SendSymbol className="size-[18px]" />
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
