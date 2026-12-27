import { post, request } from "./http";
import type { AdminApi, ChatApi, DashboardApi } from "./dashboard-types";

const enc = encodeURIComponent;

export const dashboardApi: DashboardApi = {
  getOverview: () => request("/me/overview"),
  getPlan: () => request("/me/plan"),
  getPlanHead: () => request("/me/plan/head"),
  getVersions: () => request("/me/plan/versions"),
  getSchedule: (_id, start, days) => request(`/me/schedule?start=${enc(start)}&days=${days}`),
  getProgress: () => request("/me/progress"),
  getIntegrations: () => request("/me/integrations"),
  getTaskChecks: () => request("/me/tasks"),
  setTaskCheck: async (_id, task_key, done) => {
    await post("/me/tasks", { task_key, done }, "PUT");
  },
  finishPractice: () => post("/me/practice/finish"),
  finishTest: (_id, session_id) => post("/me/tests/finish", { session_id }),
  updateHours: (_id, hours_per_week) => post("/me/hours", { hours_per_week }, "PUT"),
  updateGoal: (_id, goal_id) => post("/me/goal", { goal_id }, "PUT"),
};

export const chatApi: ChatApi = {
  ask: (_id, body) => post("/me/chat", body),
  act: (_id, body) => post("/me/buddy/act", body),
  memory: () => request("/me/buddy/memory"),
  transcribe: (_id, body) => post("/me/voice/transcribe", body),
  speak: (_id, body) => post("/me/voice/speak", body),
  explain: (_id, body) => post("/me/translate", body),
};

export const adminApi: AdminApi = {
  me: () => request("/admin/me"),
  login: async (email, password) => {
    await post("/admin/login", { email, password });
  },
  logout: async () => {
    await post("/admin/logout");
  },
  overview: () => request("/admin/overview"),
  content: () => request("/admin/content"),
  students: () => request("/admin/students"),
  student: (id) => request(`/admin/students/${enc(id)}`),
  saveStudent: (id, changes) => post(`/admin/students/${enc(id)}/profile`, changes, "PUT"),
  addEvidence: (id, input) => post(`/admin/students/${enc(id)}/evidence`, input),
  whatIf: (id, preset) => post(`/admin/students/${enc(id)}/what-if`, { preset }),
  rebuildEmbeddings: (force) => post("/admin/embeddings/rebuild", { force: !!force }),
  audit: (before) => request(`/admin/audit?limit=50${before ? `&before=${before}` : ""}`),
  reset: () => post("/admin/reset", { confirm: "RESET" }),
};
