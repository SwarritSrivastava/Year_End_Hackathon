import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";

export const metadata: Metadata = { title: "Set up your plan | Learning Buddy" };

export default function OnboardingPage() {
  return <OnboardingFlow />;
}
