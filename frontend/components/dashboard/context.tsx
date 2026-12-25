"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { OverviewResponse, PlanVersion } from "@/lib/api";
import { recheckGoal } from "@/lib/mastery/client";

export type ScreenContext = { screen: string; facts: string; suggestions: string[] };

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
    setDraft(q ? { text: q, send } : null);
    setChatOpen(true);
  }, []);
  const takeDraftQuestion = useCallback(() => {
    const q = draftQuestion;
    setDraft(null);
    return q;
  }, [draftQuestion]);

  const value = useMemo<Dash>(
    () => ({ studentId, data, setPlan, reload, screen, setScreen, chatOpen, openChat, closeChat: () => setChatOpen(false), draftQuestion, takeDraftQuestion }),
    [studentId, data, setPlan, reload, screen, chatOpen, openChat, draftQuestion, takeDraftQuestion],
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
  const key = ctx ? `${ctx.screen}\n${ctx.facts}\n${ctx.suggestions.join("|")}` : "";
  useEffect(() => {
    if (ctx) setScreen(ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, setScreen]);
}
