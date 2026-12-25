import { post, request } from "./http";
import type { OnboardingApi } from "./onboarding-types";

export const httpOnboardingApi: OnboardingApi = {
  getGoals: () => request("/goals"),
  parseGoal: (text) => post("/goal/parse", { text }),
  submitProfile: (profile) => post("/me/profile", profile, "PUT"),
};
