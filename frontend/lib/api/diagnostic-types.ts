export type Difficulty = "easy" | "medium" | "hard";

export type DiagnosticSkill = {
  skill_id: string;
  name: string;
  required_level: number;
  prior: number;
  covered: boolean;
  prerequisites: string[];
};

export type SkillProgressState = "pending" | "active" | "done" | "skipped" | "not_covered";

export type SkillProgress = {
  skill_id: string;
  state: SkillProgressState;
  call?: "above_bar" | "below_bar" | "uncertain" | "inferred_above" | "inferred_below" | "not_reached" | "not_covered" | null;
  p_above?: number;
  n_items: number;
  n_correct: number;
  mastery: number;
  next_difficulty: Difficulty | null;
  skip_reason: string | null;
};

export type DiagnosticProgress = {
  answered: number;
  max_items: number;
  estimated_total: number;
  elapsed_sec: number;
  budget_sec: number;
  skills: SkillProgress[];
};

export type DiagnosticSession = {
  session_id: string;
  status: "active" | "finished";
  goal_id: string;
  budget_sec: number;
  max_items: number;
  skills: DiagnosticSkill[];
  progress: DiagnosticProgress;
};

export type QuestionMeta = {
  question_id: string;
  skill_id: string;
  topic_id: string | null;
  difficulty: Difficulty;
  type: string;
  expected_time_sec: number;
  level?: number;
  level_name?: string;
  kc_ids?: string[];
  format?: "mcq" | "two_tier" | "numeric" | "multi_select" | "ordering" | "fill_blank" | "short_answer";
  transfer?: boolean;
};

export type NextResponse =
  | { status: "question"; question: QuestionMeta; reason_codes: string[]; explanation: string; progress: DiagnosticProgress }
  | { status: "stop"; stop_reason: "all_skills_decided" | "item_cap" | "time_budget"; progress: DiagnosticProgress };

export type RenderedQuestion = QuestionMeta & {
  stem: string;
  options: string[];
  code?: string;
  reason_options?: string[];
  hint?: string;
  unit?: string | null;
  steps?: string[];
  blanks?: { kind: "number" | "text" }[];
  max_chars?: number;
  min_words?: number;
  rubric_points?: number;
  rubric_hint?: string | null;
};

export type AnswerValue = string | number | number[] | string[];

export type Confidence = "sure" | "unsure" | "guess";

export type AnswerRequest = {
  student_id: string;
  session_id: string;
  question_id: string;
  choice: number | null;
  reason_choice?: number | null;
  response?: AnswerValue | null;
  confidence?: Confidence | null;
  time_spent_sec: number;
};

export type AnswerResponse = {
  correct: boolean;
  difficulty_change: "up" | "down" | "same" | "new_skill" | "end";
  progress: DiagnosticProgress;
};

export type SkillResultStatus =
  | "demonstrated"
  | "likely_met_low_evidence"
  | "developing"
  | "weak"
  | "skipped"
  | "not_covered"
  | "not_reached";

export type SkillResult = {
  skill_id: string;
  name: string;
  required_level: number;
  prior: number;
  mastery: number;
  confidence: number;
  status: SkillResultStatus;
  n_items: number;
  n_correct: number;
  claimed: number | null;
  claim_vs_test: "higher" | "lower" | "matches" | null;
  skip_reason: string | null;
  state?: "above_bar" | "below_bar" | "uncertain" | "inferred_above" | "inferred_below" | "not_reached" | "not_covered";
  p_above?: number;
  theta?: number;
  se?: number;
  bar?: number;
  inferred_from?: string[];
  misconceptions?: { id: string; text: string; belief: number }[];
  evidence?: { tested: number; practice: number; prior_sources: string[] };
};

export type PlanStep = {
  skill_id: string;
  name: string;
  action: "foundation" | "practice" | "assess" | "skip";
  why: string;
};

export type DiagnosticResult = {
  session_id: string;
  goal_id: string;
  goal_name: string;
  answered: number;
  elapsed_sec: number;
  stop_reason: string;
  readiness_before: number;
  readiness_after: number;
  skills: SkillResult[];
  plan_start: PlanStep[];
  plan_changes: { skill_id: string; name: string; before: PlanStep["action"]; after: PlanStep["action"] }[];
  alignment_flags: { type: string; skill_id?: string; message: string }[];
  calibration?: number | null;
  speed?: { fast: number; slow: number; normal: number; per_skill: { skill_id: string; name: string; fast: number; slow: number }[] };
};

export type DiagnosticApi = {
  startSession(studentId: string): Promise<DiagnosticSession>;
  next(studentId: string, sessionId: string): Promise<NextResponse>;
  jump?(studentId: string, sessionId: string, skillId: string): Promise<NextResponse>;
  getQuestion(questionId: string): Promise<RenderedQuestion>;
  answer(body: AnswerRequest): Promise<AnswerResponse>;
  getResult(studentId: string, sessionId: string): Promise<DiagnosticResult>;
  getSummary(studentId: string, sessionId: string): Promise<{ text: string }>;
};
