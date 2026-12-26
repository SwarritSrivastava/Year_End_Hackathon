"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, chatApi } from "@/lib/api";
import type { BuddyActResult, BuddyMemory, BuddyPage, BuddyProposal, ChatSource } from "@/lib/api/dashboard-types";
import { ChatIcon, CloseIcon } from "@/components/ui/icons";
import { BuddyMarkdown } from "./buddy-markdown";
import { useDashboard } from "./context";
import { ListenButton } from "./listen-button";
import { VoiceInput } from "./voice-input";
import { LiveTutor } from "./live-tutor";
import { LANGUAGES, htmlLang, isLanguage, loadLanguage, saveLanguage, type LanguageCode } from "@/lib/languages";

type ProposalState = "open" | "running" | "done" | "dismissed";
type Msg =
  | { role: "you"; text: string; language?: LanguageCode }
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
  const { studentId, data, screen, chatOpen, closeChat, takeDraftQuestion, setPlan, reload } = useDashboard();
  const router = useRouter();
  const [memory, setMemory] = useState<BuddyMemory | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [language, setLanguage] = useState<LanguageCode>("en-IN");
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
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
      if (e.button !== 0) return;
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
    setMsgs((m) => [...m.filter((x) => x.role !== "error"), { role: "you", text: message, language }]);
    setText("");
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
    setVoiceNote("Check the text, then press Send.");
    input.current?.focus();
  };

  const setProposalState = (index: number, state: ProposalState) =>
    setMsgs((m) => m.map((x, i) => (i === index && x.role === "buddy" ? { ...x, proposalState: state } : x)));

  async function act(proposal: BuddyProposal, index: number | null) {
    if (index !== null) setProposalState(index, "running");
    setBusy(true);
    try {
      const result = await chatApi.act(studentId, { proposal, conversation_id: conversation, language });
      if (result.plan) setPlan(result.plan);
      else reload();
      if (index !== null) setProposalState(index, "done");
      setMsgs((m) => [...m, { role: "result", result }]);
    } catch (e) {
      if (index !== null) setProposalState(index, "open");
      setMsgs((m) => [
        ...m,
        { role: "result", result: { status: "refused", title: "Not done", lines: [e instanceof Error ? e.message : "Something went wrong."] } },
      ]);
    } finally {
      setBusy(false);
    }
  }

  const openPage = (page: BuddyPage) => {
    router.push(PAGE_PATH[page]);
    closeChat();
  };

  if (!shown) return null;
  return (
    <>
      <button
        type="button"
        aria-label="Close Ask Manabi"
        tabIndex={-1}
        onClick={closeChat}
        className={`fixed inset-0 z-30 bg-ink/25 ${chatOpen ? "lb-fade-in" : "lb-fade-out"}`}
      />
      <aside
        ref={panel}
        id="buddy-panel"
        aria-label="Ask Manabi"
        className={`fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line bg-surface shadow-2xl sm:w-[26rem] ${chatOpen ? "lb-drawer-in" : "lb-drawer-out"}`}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-5">
          <span aria-hidden className="flex size-8 items-center justify-center rounded-field bg-accent text-white">
            <ChatIcon className="size-[18px]" />
          </span>
          <h2 className="flex-1 font-extrabold">Ask Manabi</h2>
          <label htmlFor="buddy-language" className="sr-only">
            Manabi&apos;s language
          </label>
          <select
            id="buddy-language"
            value={language}
            onChange={(e) => isLanguage(e.target.value) && pickLanguage(e.target.value)}
            className="h-10 rounded-field border border-rule bg-surface px-2 text-[0.875rem] font-bold focus:border-ink focus:outline-none"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} lang={htmlLang(l.code)}>
                {l.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={closeChat} className="flex size-10 items-center justify-center rounded-field hover:bg-chalk">
            <CloseIcon className="size-5" />
            <span className="sr-only">Close Ask Manabi</span>
          </button>
        </div>

        <div ref={log} className="flex-1 space-y-4 overflow-y-auto px-5 py-5" aria-live="polite">
          {msgs.length === 0 && memory && memory.lines.length > 0 && (
            <div className="border-l-2 border-accent pl-3">
              <p className="text-[0.8125rem] font-bold text-graphite">Since last time</p>
              <ul className="mt-1 space-y-1 text-[0.9375rem]">
                {memory.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          )}
          {msgs.length === 0 && (
            <div>
              <p className="text-[0.8125rem] font-bold text-graphite">I can also change your plan</p>
              <p className="mt-1 text-[0.9375rem] text-graphite">
                {CAN_DO.map((q, i) => (
                  <span key={q}>
                    {i > 0 && " · "}
                    <button type="button" onClick={() => setText(q)} className="underline-offset-4 hover:text-ink hover:underline">
                      {q}
                    </button>
                  </span>
                ))}
              </p>
            </div>
          )}
          {msgs.length === 0 && screen.suggestions.length > 0 && (
            <div>
              <p className="text-[0.8125rem] font-bold text-graphite">Try asking</p>
              <ul className="mt-2 space-y-2">
                {screen.suggestions.map((q) => (
                  <li key={q}>
                    <button
                      type="button"
                      onClick={() => void send(q)}
                      className="w-full rounded-field border border-line px-3 py-2.5 text-left text-[0.9375rem] hover:border-ink"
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
              <p key={i} dir="auto" lang={m.language ? htmlLang(m.language) : undefined}
                className="ml-10 rounded-panel bg-ink px-4 py-2.5 text-[0.9375rem] text-white">
                {m.text}
              </p>
            ) : m.role === "buddy" ? (
              <div key={i} lang={m.language ? htmlLang(m.language) : undefined} className="mr-4 text-[0.9375rem]">
                <BuddyMarkdown text={m.text} />
                {m.untranslated && <p className="mt-1 text-[0.8125rem] text-graphite">Translation is unavailable right now, so this is in English.</p>}
                <ListenButton studentId={studentId} text={m.text} language={m.language ?? "en-IN"} />
                {m.proposal && m.proposalState !== "dismissed" && (
                  <div className="mt-3 rounded-field border border-ink px-3.5 py-3">
                    <p className="font-bold">{m.proposal.title}</p>
                    {m.proposal.detail && <p className="mt-1 text-[0.875rem] text-graphite">{m.proposal.detail}</p>}
                    {m.proposalState === "open" && (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void act(m.proposal as BuddyProposal, i)}
                          className="h-9 rounded-field bg-accent px-3.5 text-[0.875rem] font-bold text-white hover:bg-accent-strong disabled:opacity-50"
                        >
                          Yes, do it
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setProposalState(i, "dismissed")}
                          className="h-9 rounded-field border border-line px-3.5 text-[0.875rem] font-bold hover:border-ink disabled:opacity-50"
                        >
                          Not now
                        </button>
                      </div>
                    )}
                    {m.proposalState === "running" && <p className="mt-2 text-[0.875rem] text-graphite">Updating your plan…</p>}
                  </div>
                )}
                {m.navigate && (
                  <button type="button" onClick={() => openPage(m.navigate!.page)} className="mt-2 font-bold text-accent underline-offset-4 hover:underline">
                    Open {m.navigate.label} →
                  </button>
                )}
                {m.remembered && m.remembered.length > 0 && (
                  <p className="mt-2 text-[0.8125rem] text-graphite">Noted for later: {m.remembered.join("; ")}</p>
                )}
                {m.sources && m.sources.length > 0 && !m.proposal && (
                  <div className="mt-2">
                    <p className="text-[0.8125rem] font-bold text-graphite">Based on</p>
                    <ul className="mt-1 space-y-1 text-[0.875rem]">
                      {m.sources.map((src) => (
                        <li key={`${src.type}-${src.id}`} className="rounded-field border border-rule px-2.5 py-1.5">
                          {src.type === "lesson" ? (
                            <span>
                              <Link href={`/dashboard/lesson?topic=${encodeURIComponent(src.id)}`}
                                onClick={closeChat} className="font-bold text-accent underline underline-offset-4">
                                {src.title}
                              </Link>
                              {src.detail ? <span className="text-graphite">, {src.detail}</span> : null}
                              <span className="text-graphite"> (lesson)</span>
                            </span>
                          ) : (
                            <span>
                              {src.url ? (
                                <a href={src.url} target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-4">
                                  {src.title}
                                </a>
                              ) : (
                                <span className="font-bold">{src.title}</span>
                              )}
                              {src.detail ? <span className="text-graphite">, {src.detail}</span> : null}
                              <span className="text-graphite"> (open resource)</span>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : m.role === "result" ? (
              <div
                key={i}
                className={
                  "mr-4 rounded-field border-l-2 py-1 pl-3 text-[0.9375rem] " + (m.result.status === "done" ? "border-ink" : "border-accent")
                }
              >
                <p className="font-bold">
                  <span aria-hidden className={"mr-2 inline-block size-2 rounded-full align-middle " + (m.result.status === "done" ? "bg-ink" : "bg-accent")} />
                  {m.result.title}
                </p>
                {m.result.lines.map((l) => (
                  <div key={l} className="mt-1">
                    <BuddyMarkdown text={l} />
                  </div>
                ))}
                {m.result.status === "done" && (
                  <button type="button" onClick={() => openPage("plan_changes")} className="mt-2 text-[0.875rem] font-bold text-accent underline-offset-4 hover:underline">
                    See what changed →
                  </button>
                )}
              </div>
            ) : m.role === "error" ? (
              <div key={i} role="alert" className="rounded-field border border-danger/30 bg-danger-wash px-4 py-3 text-[0.9375rem] text-danger">
                <p>{m.text}</p>
                <button type="button" onClick={() => void send(m.retry)} className="mt-1 font-bold underline underline-offset-4">
                  Try again
                </button>
              </div>
            ) : null,
          )}
          {busy && (
            <div role="status" className="flex items-center gap-3 text-[0.9375rem] text-graphite">
              <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-line border-t-ink" />
              {slow ? "Taking longer than usual…" : "Thinking…"}
            </div>
          )}
        </div>

        {chatOpen && <LiveTutor key={studentId} />}
        {voiceNote && (
          <p role="status" className="shrink-0 border-t border-line px-4 pt-3 text-[0.8125rem] text-graphite">
            {voiceNote}
          </p>
        )}
        <form
          className={`flex shrink-0 items-end gap-2 p-4 ${voiceNote ? "" : "border-t border-line"}`}
          onSubmit={(e) => {
            e.preventDefault();
            setVoiceNote(null);
            void send(text);
          }}
        >
          <label htmlFor="buddy-q" className="sr-only">
            Your question
          </label>
          <textarea
            id="buddy-q"
            lang={htmlLang(language)}
            dir="auto"
            ref={input}
            rows={1}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                setVoiceNote(null);
                void send(text);
              }
            }}
            placeholder="Type or speak"
            className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-field border border-rule px-3 py-2.5 text-[0.9375rem] focus:border-ink focus:outline-none"
          />
          <VoiceInput studentId={studentId} language={language} disabled={busy} onText={addTranscript} onError={setVoiceNote} />
          <button type="submit" disabled={busy || !text.trim()} className="h-11 rounded-field bg-accent px-4 font-bold text-white hover:bg-accent-strong disabled:opacity-50">
            Send
          </button>
        </form>
      </aside>
    </>
  );
}
