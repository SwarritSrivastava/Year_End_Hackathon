import type { Metadata } from "next";
import { TestFlow } from "@/components/tests/test-flow";

export const metadata: Metadata = { title: "Module test | Learning Buddy" };

export default function TestPage() {
  return <TestFlow />;
}
