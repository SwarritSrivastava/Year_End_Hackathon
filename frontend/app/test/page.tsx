import type { Metadata } from "next";
import { TestFlow } from "@/components/tests/test-flow";

export const metadata: Metadata = { title: "Module test | Manabi" };

export default function TestPage() {
  return <TestFlow />;
}
