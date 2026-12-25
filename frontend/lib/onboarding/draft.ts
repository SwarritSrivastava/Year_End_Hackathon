export type Draft = {
  version: 3;
  step: number;
  furthest: number;
  submitted_at: string | null;
  name: string;
  goal_text: string;
  goal_id: string | null;
  ratings: Record<string, number>;
  hours_per_week: number;
};

export const newDraft = (name = ""): Draft => ({
  version: 3,
  step: 0,
  furthest: 0,
  submitted_at: null,
  name,
  goal_text: "",
  goal_id: null,
  ratings: {},
  hours_per_week: 8,
});

const key = (studentId: string) => `lb.onboarding.${studentId}`;

export function loadDraft(studentId: string): Draft | null {
  try {
    const raw = localStorage.getItem(key(studentId));
    const draft = raw ? (JSON.parse(raw) as Draft) : null;
    return draft?.version === 3 ? draft : null;
  } catch {
    return null;
  }
}

export function saveDraft(studentId: string, draft: Draft): boolean {
  try {
    localStorage.setItem(key(studentId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}
