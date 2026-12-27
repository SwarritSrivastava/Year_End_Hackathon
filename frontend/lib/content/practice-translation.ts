import type { Rendered } from "@/lib/mastery/client";

export const MAX_TRANSLATION_CHARS = 4000;

type PracticeQuestion = Pick<Rendered, "format" | "stem" | "options" | "reason_options">;

export function practiceTranslationText({ format, stem, options, reason_options }: PracticeQuestion) {
  if ((format !== "mcq" && format !== "two_tier") || !stem.trim() || !options.length) return "";
  const choices = options.map((text, index) => `${String.fromCharCode(65 + index)}. ${text}`);
  const reasons = reason_options?.map((text, index) => `${index + 1}. ${text}`);
  const text = [stem, "", ...choices, ...(reasons?.length ? ["", "Reasons:", ...reasons] : [])].join("\n");
  return text.length <= MAX_TRANSLATION_CHARS ? text : "";
}
