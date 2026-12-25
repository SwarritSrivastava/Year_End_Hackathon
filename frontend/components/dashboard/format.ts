export const pct = (x: number | null | undefined) => (x === null || x === undefined ? "–" : `${Math.round(x * 100)}%`);

export function mins(m: number) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function parseDay(s: string) {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const longDate = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
export const shortDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function mondayOf(d = new Date()) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function triggerLabel(t: string) {
  const map: Record<string, string> = {
    generate: "First plan",
    profile_submitted: "Goal and skills set up",
    diagnostic_completed: "After the starting test",
    practice: "After practice",
    scheduled_test: "After a topic test",
    hours_changed: "Study time changed",
    goal_changed: "Goal changed",
    life_event: "Lighter stretch (told Manabi)",
    life_event_ended: "Back to normal study time",
    admin_edit: "Updated by admin",
    admin_score: "Score recorded by admin",
  };
  return map[t] ?? t.replace(/_/g, " ");
}

export const stamp = (s: string) => {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
