/** Skills and levels (issue #98). Admin-only: the database hides them from visitors. */
export const skillLevels = ["basic", "good", "expert"] as const;
export type SkillLevel = (typeof skillLevels)[number];
export const levelLabels: Record<SkillLevel, [string, string]> = {
  basic: ["أساسي", "Basic"],
  good: ["جيد", "Good"],
  expert: ["خبير", "Expert"],
};

export type Skill = { id: string; name: string; name_en: string };
export type MemberSkill = { member_id: string; skill_id: string; level: SkillLevel };
export type MemberSkillsSave = {
  software: string | null;
  skills: { skill_id: string; level: SkillLevel }[];
};

/** True when the member has the skill at `level` or higher; an empty skill matches everyone. */
export function hasSkill(
  rows: MemberSkill[],
  memberId: string,
  skillId: string,
  level: SkillLevel,
) {
  if (!skillId) return true;
  const min = skillLevels.indexOf(level);
  return rows.some(
    (row) =>
      row.member_id === memberId &&
      row.skill_id === skillId &&
      skillLevels.indexOf(row.level) >= min,
  );
}

/** The skill fields as the form sent them, or null when they were not shown. */
export function memberSkillsFromForm(values: Record<string, string>): MemberSkillsSave | null {
  if (!("software" in values)) return null;
  const skills = Object.entries(values).flatMap(([key, level]) =>
    key.startsWith("skill:") && skillLevels.includes(level as SkillLevel)
      ? [{ skill_id: key.slice(6), level: level as SkillLevel }]
      : [],
  );
  return { software: values["software"]?.trim() || null, skills };
}
