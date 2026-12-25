import type { Metadata } from "next";
import { DiagnosticFlow } from "@/components/diagnostic/diagnostic-flow";

export const metadata: Metadata = { title: "Diagnostic test | Learning Buddy" };

export default function DiagnosticPage() {
  return <DiagnosticFlow />;
}
