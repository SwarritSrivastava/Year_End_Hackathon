"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { OverviewResponse, PlanVersion } from "@/lib/api";
import type { BuddyActResult, BuddyProposal } from "@/lib/api/dashboard-types";
import { recheckGoal } from "@/lib/mastery/client";

export type PendingProposal = { proposal: BuddyProposal; busy: boolean; confirm: () => Promise<BuddyActResult>; dismiss: () => void };

export type ScreenContext = { screen: string; facts: string; suggestions: string[]; topic?: string };

type Dash = {
  studentId: string;
  data: OverviewResponse;
  setPlan: (v: PlanVersion) => void;
  reload: () => void;
  screen: ScreenContext;
  setScreen: (c: ScreenContext) => void;
  chatOpen: boolean;
  openChat: (question?: string, send?: boolean) => void;
  closeChat: () => void;
  draftQuestion: Draft | null;
  takeDraftQuestion: () => Draft | null;
  pending: PendingProposal | null;
  setPending: (p: PendingProposal | null) => void;
};

export type Draft = { text: string; send: boolean };

const Ctx = createContext<Dash | null>(null);

export function DashboardProvider({
  studentId,
  initial,
  reload,
  children,
}: {
  studentId: string;
  initial: OverviewResponse;
  reload: () => void;
  children: React.ReactNode;
}) {
  const [data, setData] = useState(initial);
  const [screen, setScreen] = useState<ScreenContext>({ screen: "Dashboard", facts: "", suggestions: [] });
  const [chatOpen, setChatOpen] = useState(false);
  const [draftQuestion, setDraft] = useState<Draft | null>(null);
  const [pending, setPending] = useState<PendingProposal | null>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => setData(initial), [initial]);

  const setPlan = useCallback((plan: PlanVersion) => {
    const { hours_per_week, goal_id, goal_name } = plan.plan;
    setData((d) => ({ ...d, plan, overview: { ...d.overview, hours_per_week, goal_id, goal_name } }));
  }, []);
  const goalId = data.overview.goal_id;
  const shownGoal = useRef(goalId);
  useEffect(() => {
    if (shownGoal.current === goalId) return;
    shownGoal.current = goalId;
    recheckGoal(studentId);
    reload();
  }, [goalId, studentId, reload]);
  const openChat = useCallback((q?: string, send = false) => {
    if (!document.activeElement?.closest("#buddy-panel")) opener.current = document.activeElement;
    setDraft(q ? { text: q, send } : null);
    setChatOpen(true);
  }, []);
  const closeChat = useCallback(() => {
    setChatOpen(false);
    setTimeout(() => {
      const active = document.activeElement;
      if (active && active !== document.body && !active.closest("#buddy-panel, [data-buddy-backdrop]")) return;
      const visible = (el: Element | null | undefined): el is HTMLElement => el instanceof HTMLElement && el !== document.body && el.isConnected && el.getClientRects().length > 0;
      const target = visible(opener.current) ? opener.current : [...document.querySelectorAll("[data-ask]")].find(visible);
      if (visible(target)) target.focus({ preventScroll: true });
    }, 0);
  }, []);
  const takeDraftQuestion = useCallback(() => {
    const q = draftQuestion;
    setDraft(null);
    return q;
  }, [draftQuestion]);

  const value = useMemo<Dash>(
    () => ({ studentId, data, setPlan, reload, screen, setScreen, chatOpen, openChat, closeChat, draftQuestion, takeDraftQuestion, pending, setPending }),
    [studentId, data, setPlan, reload, screen, chatOpen, openChat, closeChat, draftQuestion, takeDraftQuestion, pending],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDashboard() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDashboard outside DashboardProvider");
  return v;
}

export function useScreenContext(ctx: ScreenContext | null) {
  const { setScreen } = useDashboard();
  const key = ctx ? `${ctx.screen}\n${ctx.facts}\n${ctx.suggestions.join("|")}\n${ctx.topic ?? ""}` : "";
  useEffect(() => {
    if (ctx) setScreen(ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, setScreen]);
}
