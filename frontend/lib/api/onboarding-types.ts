export type GoalSkill = { skill_id: string; name: string; required_level: number; importance?: number };

export type Goal = {
  goal_id: string;
  name: string;
  description: string;
  what_the_work_is: string;
  typical_roles: string[];
  skills: GoalSkill[];
};

export type GoalParseResponse = {
  status: "matched" | "unsure" | "unsupported";
  goal_id: string | null;
  message?: string;
};

export type ProfileInput = {
  name: string;
  goal_id: string;
  goal_text: string;
  hours_per_week: number;
  self_declared_skills: Record<string, number>;
};

export type ProfileResult = { version: number; readiness: number };

export interface OnboardingApi {
  getGoals(): Promise<Goal[]>;
  parseGoal(text: string): Promise<GoalParseResponse>;
  submitProfile(profile: ProfileInput): Promise<ProfileResult>;
}
