import type { Prior } from "./irt";

export type Pool = "diagnostic" | "practice" | "mastery";
export type Source = Pool | "test";
export type Confidence = "sure" | "unsure" | "guess";

export type ItemFormat = "mcq" | "two_tier" | "numeric" | "multi_select" | "ordering" | "fill_blank" | "short_answer";

export type AnswerValue = string | number | number[] | string[];

export type BankOption = { id: string; text: string; correct: boolean; misconception: string | null; feedback: string };

export type BankItem = {
  item_id: string;
  skill_id: string;
  kc_ids: string[];
  level: number;
  level_name: string;
  difficulty: "easy" | "medium" | "hard";
  format: ItemFormat;
  context: string;
  transfer: boolean;
  family_id: string;
  pool: Pool;
  expected_time_sec: number;
  stem: string;
  code?: string;
  options: BankOption[];
  reason_options?: BankOption[];
  answer?: number | number[];
  reason_answer?: number;
  numeric?: { value: number; abs_tol: number | null; rel_tol: number | null; unit: string | null };
  numeric_wrong?: { value: number; misconception: string | null; feedback: string }[];
  steps?: { id: string; text: string }[];
  order_rules?: { first: number; then: number; misconception: string | null; feedback: string }[];
  blanks?: { accept?: string[]; numeric?: { value: number; abs_tol: number | null; rel_tol: number | null; unit: string | null } }[];
  blank_wrong?: { blank: number; text: string; misconception: string | null; feedback: string }[];
  rubric?: { points: { id: string; text: string; keywords: string[] }[]; pass_at: number };
  misconception_keywords?: { keywords: string[]; misconception: string | null; feedback: string }[];
  rubric_hint?: string;
  model_answer?: string;
  answer_text?: string;
  explanation?: string;
  hint?: string;
  targets_misconception?: string;
  misconception_ids?: string[];
  irt: { a: number; b: number; c: number; calibrated: boolean };
};

export type SkillMeta = {
  skill_id: string;
  name: string;
  prerequisites: string[];
  kcs: { kc_id: string; name: string }[];
  misconceptions: { id: string; text: string }[];
};

export type GoalSkill = { skill_id: string; name?: string; required_level: number; weight?: number };

export type MasteryEvent =
  | { type: "diagnostic_start"; session_id: string; at?: string }
  | { type: "diagnostic_end"; reason?: string; at?: string }
  | { type: "retire_items"; item_ids: string[]; at?: string }
  | {
      type: "response";
      item_id: string;
      source: Source;
      session_id?: string;
      correct: boolean;
      misconception?: string | null;
      confidence?: Confidence | null;
      hint?: boolean;
      time_sec?: number;
      reopened?: boolean;
      at?: string;
    }
  | { type: "check_start"; session_id: string; skill_id: string; round?: number; at?: string }
  | { type: "check_end"; at?: string }
  | { type: "test_start"; test_id: string; session_id: string; title: string; skill_ids: string[]; item_ids: string[]; limit_sec: number; at?: string }
  | { type: "test_end"; session_id: string; reason: "finished" | "time_up" | "ended"; at?: string }
  | { type: "test_synced"; session_id: string; version: number | null; at?: string };

export type ResponseRec = {
  item_id: string;
  source: Source;
  session_id: string | null;
  correct: boolean;
  hint: boolean;
  confidence: Confidence | null;
  misconception: string | null;
  level: number;
  kc_ids: string[];
  transfer: boolean;
  format: ItemFormat;
  seq: number;
  at: string | null;
  speed?: "fast" | "slow" | "normal" | null;
  time_sec?: number;
  expected_sec?: number;
};

export type KcState = {
  p: number;
  p0: number;
  n: number;
  correct: number;
  hist: [number, boolean, boolean][];
  wrong_streak: number;
  learned_at: string | null;
};

export type DiagState = "above_bar" | "below_bar" | "uncertain" | "inferred_above" | "inferred_below" | "not_reached" | "not_covered";

export type Condition = { id: "M1" | "M2" | "M3" | "M4"; label: string; test: string; pass: boolean; applicable?: boolean };

export type CheckDecision = {
  skill_id: string;
  outcome: "mastered" | "almost" | "not_yet";
  p_above: number;
  theta: number;
  se: number;
  conditions: Condition[];
  reasons: string[];
  next_targets: string[];
  evidence: { diagnostic: number; mastery: number; practice: number };
};

export type CheckRun = {
  session_id: string;
  skill_id: string;
  round: number;
  responses: number[];
  start_seq: number;
  decision?: CheckDecision;
  end_seq?: number;
  second_round_possible?: boolean;
};

export type SkillRun = {
  skill_id: string;
  name: string;
  required_level: number;
  bar: number;
  weight: number;
  covered: boolean;
  prior: Prior;
  post: number[];
  responses: ResponseRec[];
  inferred: string[];
  diag: { n: number; stopped: boolean; stop_reason: string | null; state: DiagState | null; last_kc: string | null; l3_correct: boolean };
  kc: Record<string, KcState> | null;
  ready_seq: number | null;
  misconceptions: Record<string, [number, number]>;
  checks: CheckRun[];
  mastered: { at: string | null; evidence: CheckDecision["evidence"]; retention_due: string[] } | null;
  practice_started: boolean;
};

export type EngineState = {
  student_id: string;
  order: string[];
  skills: Record<string, SkillRun>;
  prereq: Record<string, string[]>;
  diagnostic: { session_id: string | null; status: "none" | "active" | "finished"; answered: number; elapsed_sec: number; stop_reason: string | null; skills: string[]; started_at?: string | null };
  active_check: CheckRun | null;
  calibration: { sum: number; n: number };
  seq: number;
  seen: string[];
  now: string | null;
};

export type NextDiagnostic =
  | { status: "question"; item_id: string; skill_id: string; reason_codes: string[]; why: string; priority: number }
  | { status: "stop"; stop_reason: string };

export type PracticePool = { target_level: number; seen: number; pool_size: number; repeat: boolean };

export type NextPractice =
  | ({ status: "question"; item_id: string; mode: "repair"; misconception: string; why: string } & PracticePool)
  | ({ status: "question"; item_id: string; mode: "weakest_kc"; kc_id: string; unlocked_level: number; why: string } & PracticePool)
  | { status: "none"; reason: string };

export type NextCheck = { status: "question"; item_id: string; reason_codes: string[]; why: string } | { status: "stop"; stop_reason: string };

export type Signal = { signal: string; text: string; action: string; kc_id?: string; misconception?: string };

export type SkillSummary = {
  skill_id: string;
  name: string;
  required_level: number;
  bar: number;
  theta: number;
  se: number;
  p_above: number;
  mastery: number;
  diag_state: DiagState | null;
  status: string;
  inferred_from: string[];
  evidence: { tested: number; practice: number; prior_sources: string[] };
  misconceptions: { id: string; text: string; belief: number }[];
  kcs: { kc_id: string; name: string; p_learned: number }[];
  ready: boolean;
  last_check: CheckDecision | null;
  mastered: SkillRun["mastered"];
  review_due: { kc_id: string; due: string[] }[];
};

export type ReportSkill = SkillSummary & { state: DiagState; plan_action: "skip" | "practice" | "foundation" | "assess"; items_used: number };

export type DiagnosticReport = {
  session_id: string | null;
  status: string;
  stop_reason: string | null;
  answered: number;
  elapsed_sec: number;
  calibration: number | null;
  skills: ReportSkill[];
};
