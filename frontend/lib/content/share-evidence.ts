import type { SkillMastery } from "@/lib/api";
import type { SkillSummary } from "@/lib/mastery/types";

type GoalSkill = Pick<SkillMastery, "skill_id" | "evidence_strength">;
type CheckedSkill = Pick<SkillSummary, "skill_id" | "name"> & {
  mastered: { at: string | null; evidence: { mastery: number } } | null;
};

export function masteryEvidenceLines(goalSkills: readonly GoalSkill[], checkedSkills: readonly CheckedSkill[]) {
  const strength = new Map(goalSkills.map((skill) => [skill.skill_id, skill.evidence_strength]));
  return checkedSkills.flatMap(({ skill_id, name, mastered }) => {
    const evidence = strength.get(skill_id);
    if (!mastered || !evidence) return [];
    const date = mastered.at ? new Date(mastered.at) : null;
    const when = date && Number.isFinite(date.getTime())
      ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
      : "date unavailable";
    return [`- ${name} — ${when} · ${evidence} evidence · ${mastered.evidence.mastery} mastery-check answers`];
  });
}
