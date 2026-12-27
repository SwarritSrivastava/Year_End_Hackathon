export type EvidenceStrength = "strong" | "medium" | "weak";

export type Why = {
  summary: string;
  reason_codes: string[];
  evidence_source: string;
  evidence_detail: string;
  evidence_strength: EvidenceStrength;
};

export type ResourceRef = {
  resource_id: string;
  title: string;
  provider: string;
  kind: string;
  url: string;
  find?: string | null;
  level: string;
  hours: number;
  how_to_use: string;
};

export type Topic = { title: string; minutes: number; topic_id: string | null };

export type StepStage = "done" | "now" | "next" | "later";

export type PathStep = {
  order: number;
  skill_id: string;
  name: string;
  description: string;
  status: StepStage;
  mastery: number;
  required_level: number;
  gap: number;
  foundation: boolean;
  prerequisites: string[];
  waiting_for: string[];
  unlocks: string[];
  topics: Topic[];
  resources: ResourceRef[];
  why: Why;
};

export type StudyItem = {
  item_id: string;
  skill_id: string;
  skill_name: string;
  action: string;
  label: string;
  kind: "new" | "revision";
  topics: Topic[];
  hours: number;
  priority: number;
  why: Why;
  resources: ResourceRef[];
};

export type Plan = {
  student_id: string;
  goal_id: string;
  goal_name: string;
  kb_version: string;
  readiness: number;
  hours_per_week: number;
  total_hours: number;
  weeks_needed: number;
  path: PathStep[];
  self_study: StudyItem[];
  mastery: Record<string, number>;
};

export type PlanDiff = {
  readiness: [number, number];
  mastery: Record<string, [number | null, number | null]>;
  skills: {
    added: { skill_id: string; name: string; reason: string }[];
    removed: { skill_id: string; name: string; reason: string }[];
    moved: { skill_id: string; name: string; from: number; to: number }[];
  };
  self_study: {
    added: { item_id: string; label: string; hours: number; reason: string }[];
    removed: { item_id: string; label: string; hours: number; reason: string }[];
  };
  total_hours: [number, number];
  hours_per_week: [number, number];
  reasons: string[];
  unchanged: boolean;
};

export type PlanVersion = { version: number; created_at: string; trigger: string; plan: Plan; diff: PlanDiff | null };

export type VersionSummary = { version: number; created_at: string; trigger: string; readiness: number; diff: PlanDiff | null };

export type PlanHead = { version: number | null; trigger?: string; created_at?: string; readiness?: number; reasons?: string[] };

export type ScheduleTask = {
  type: "new" | "revision";
  item_id: string;
  skill_id: string;
  title: string;
  minutes: number;
  reason: string;
  resources?: ResourceRef[];
  topic_id?: string | null;
};

export type ScheduleDay = { date: string; weekday: string; study_day: boolean; minutes: number; tasks: ScheduleTask[] };

export type Schedule = {
  start: string;
  days: number;
  hours_per_week: number;
  minutes_per_study_day: number;
  weeks: { week: number; start: string; end: string; new_minutes: number; revision_minutes: number; cap_minutes: number; skills: string[] }[];
  calendar: ScheduleDay[];
  unscheduled: { item_id: string; skill_id: string; minutes: number }[];
  notes: string[];
};

export type Overview = {
  student_id: string;
  name: string;
  goal_id: string;
  goal_name: string;
  goal_text: string;
  hours_per_week: number;
  self_ratings: Record<string, number>;
  plan_start: string;
};

export type GoalRequirement = { skill_id: string; name: string; required_level: number; importance?: number };

export type OverviewResponse = {
  overview: Overview;
  skills: Record<string, string>;
  goal_requirements: GoalRequirement[];
  plan: PlanVersion;
};

export type SkillMastery = {
  skill_id: string;
  name: string;
  mastery: number;
  required_level: number;
  status: string;
  confidence: number;
  evidence_source: string;
  evidence_strength: EvidenceStrength;
  trend: number[];
};

export type TestRecord = { date: string | null; source: string; skill_id: string; name: string; n: number; correct: number };

export type Progress = {
  readiness: number;
  readiness_history: { version: number; created_at: string; trigger: string; readiness: number }[];
  skills: SkillMastery[];
  tests: TestRecord[];
};

export type PlanUpdate = { version: number | null; diff: PlanDiff | null };

export type IntegrationItem = {
  id: string;
  name: string;
  purpose: string;
  where: string;
  status: "ready" | "setup";
  hint?: string;
};
export type Integrations = { ready: number; total: number; items: IntegrationItem[] };

export interface DashboardApi {
  getOverview(studentId: string): Promise<OverviewResponse>;
  getPlan(studentId: string): Promise<PlanVersion>;
  getPlanHead(studentId: string): Promise<PlanHead>;
  getVersions(studentId: string): Promise<VersionSummary[]>;
  getSchedule(studentId: string, start: string, days: number): Promise<Schedule>;
  getProgress(studentId: string): Promise<Progress>;
  getIntegrations(): Promise<Integrations>;
  getTaskChecks(studentId: string): Promise<string[]>;
  setTaskCheck(studentId: string, taskKey: string, done: boolean): Promise<void>;
  finishPractice(studentId: string): Promise<PlanUpdate>;
  finishTest(studentId: string, sessionId: string): Promise<PlanUpdate>;
  updateHours(studentId: string, hoursPerWeek: number): Promise<PlanVersion>;
  updateGoal(studentId: string, goalId: string): Promise<PlanVersion>;
}

export type ChatSource = { type: "lesson" | "resource"; id: string; skill_id?: string; title: string; detail?: string; url?: string };
export type BuddyProposal = { type: string; title: string; detail: string } & Record<string, unknown>;
export type BuddyPage = "today" | "plan" | "plan_week" | "plan_path" | "plan_changes" | "progress" | "goal";
export type ChatReply = {
  conversation_id: string;
  reply: string;
  sources?: ChatSource[];
  kind?: "answer" | "clarify" | "action" | "off_topic" | "side_question";
  proposal?: BuddyProposal | null;
  navigate?: { page: BuddyPage; label: string } | null;
  remembered?: string[];
  language?: string;
  translated?: boolean;
};
export type BuddyActResult = {
  status: "done" | "refused";
  title: string;
  lines: string[];
  version?: number;
  diff?: PlanDiff | null;
  plan?: PlanVersion | null;
};
export type BuddyMemory = { lines: string[]; facts: string[] };

export interface ChatApi {
  ask(studentId: string, body: { message: string; context: string; conversation_id?: string | null; language?: string }): Promise<ChatReply>;
  act(studentId: string, body: { proposal: BuddyProposal; conversation_id?: string | null; language?: string }): Promise<BuddyActResult>;
  memory(studentId: string): Promise<BuddyMemory>;
  transcribe(studentId: string, body: { audio: string; mime: string; language: string }): Promise<{ text: string; language: string }>;
  speak(studentId: string, body: { text: string; language: string }): Promise<{ audios: string[]; mime: string }>;
  explain(studentId: string, body: { text: string; language: string }): Promise<{ text: string; language: string; translated: boolean }>;
}

export type StepStatus = "ok" | "warning" | "failed";
export type PipelineStep = { id: string; label: string; status: StepStatus; detail: string };
export type ServiceHealth = { name: string; ok: boolean; ms: number; detail: string };
export type EmbeddingStats = { ready: number; total: number; model: string };

export type AuditEntry = {
  id: number;
  at: string;
  actor_email: string | null;
  action: string;
  target: string | null;
  status: StepStatus;
  summary: string;
  details: Record<string, unknown>;
  duration_ms: number | null;
};

export type AdminOverview = {
  counts: {
    students: number;
    demo_students: number;
    evidence_events: number;
    skills: number;
    goals: number;
    lessons: number;
    questions: number;
  };
  services: ServiceHealth[];
  embeddings: EmbeddingStats;
  recent: AuditEntry[];
  llm: { purpose: string; calls: number; failed: number; p50_ms: number; p95_ms: number; avg_in: number; avg_out: number }[];
};

export type AdminContent = {
  goals: { goal_id: string; name: string }[];
  skills: { skill_id: string; name: string; description: string; prerequisites: string[]; lessons: number; questions: number }[];
};

export type AdminStudentRow = {
  student_id: string;
  name: string;
  email: string;
  persona_id: string | null;
  goal_id: string;
  goal_name: string;
  hours_per_week: number | null;
  events: number;
  readiness: number | null;
  plan_version: number | null;
  last_trigger: string | null;
  updated_at: string;
};

export type DiagnosticScore = { skill_id: string; score: number; n_items: number };

export type AdminProfile = {
  goal_id: string;
  self_declared_skills: Record<string, number>;
  diagnostic_scores: DiagnosticScore[];
  constraints: { hours_per_week: number };
};

export type AdminProfileChanges = {
  goal_id?: string;
  hours_per_week?: number;
  self_declared_skills?: Record<string, number>;
  diagnostic_scores?: DiagnosticScore[];
};

export type AdminStudentDetail = {
  student_id: string;
  name: string;
  email: string;
  persona_id: string | null;
  profile: AdminProfile;
  progress: Progress;
  plan: PlanVersion;
  versions: { version: number; created_at: string; trigger: string; readiness: number; reasons: string[] }[];
  evidence: { source: string; n: number; correct: number; last: string }[];
  history: AuditEntry[];
};

export type AdminSaveResult = {
  changed_fields: string[];
  readiness_before: number | null;
  readiness_after: number;
  version: number;
  diff: PlanDiff | null;
};

export type EvidenceInput = { skill_id: string; correct: number; total: number; source: "quiz" | "mock_test" | "project_checkpoint" | "exercise"; label?: string };
export type EvidenceResult = { version: number; diff: PlanDiff | null; readiness_after: number };

export type AdminWhatIf = {
  preset: "strong" | "weak";
  quiz: { skill_id: string; n: number; correct: number }[];
  diff: PlanDiff;
  readiness_after: number;
};

export type ResetResult = { ok: boolean; steps: PipelineStep[]; signed_out: boolean };

export interface AdminApi {
  me(): Promise<{ ok: boolean; email?: string }>;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  overview(): Promise<AdminOverview>;
  content(): Promise<AdminContent>;
  students(): Promise<AdminStudentRow[]>;
  student(id: string): Promise<AdminStudentDetail>;
  saveStudent(id: string, changes: AdminProfileChanges): Promise<AdminSaveResult>;
  addEvidence(id: string, input: EvidenceInput): Promise<EvidenceResult>;
  whatIf(id: string, preset: "strong" | "weak"): Promise<AdminWhatIf>;
  rebuildEmbeddings(force?: boolean): Promise<{ built: number; needed: number; error: string | null; stats: EmbeddingStats }>;
  audit(before?: number): Promise<AuditEntry[]>;
  reset(): Promise<ResetResult>;
}
