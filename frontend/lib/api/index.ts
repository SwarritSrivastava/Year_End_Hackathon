import { httpAuthApi } from "./http";
import { httpOnboardingApi } from "./onboarding-http";
import { masteryDiagnosticApi } from "./mastery-diagnostic";

export const authApi = httpAuthApi;
export const onboardingApi = httpOnboardingApi;
export const diagnosticApi = masteryDiagnosticApi;
export { adminApi, chatApi, dashboardApi } from "./dashboard-http";

export * from "./types";
export * from "./onboarding-types";
export * from "./diagnostic-types";
export type * from "./dashboard-types";
