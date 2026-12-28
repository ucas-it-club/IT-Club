import type { FormAnswers } from "./forms.ts";
import { committees, type Question } from "./committee-forms.ts";
import { committees as committeeNames } from "./model.ts";

export const joinSlug = "committee-application";

const fields = [
  "committee",
  "fullName",
  "studentId",
  "whatsapp",
  "email",
  "major",
  "studyYear",
  "skillList",
  "skills",
  "why",
  "contribution",
  "hasExperience",
  "experience",
  "roles",
  "portfolio",
  "leadership",
  "commitment",
  "hours",
  "lateTask",
  "outsidePreference",
  "eventIdea",
  "workshopPrep",
  "initiative",
  "teamIssue",
  "eventChange",
] as const;
type Field = (typeof fields)[number];

export const joinQuestionId = (field: Field) =>
  `60000000-0000-4000-8000-${String(fields.indexOf(field) + 1).padStart(12, "0")}`;

const questions: Question[] = committees.flatMap((c) => c.steps.flatMap((s) => [...s.questions]));

function stored(field: Field, value: string) {
  if (field === "committee") return committeeNames.find(([key]) => key === value)?.[1] ?? value;
  if (field !== "hasExperience" && field !== "commitment" && field !== "hours") return value;
  const question = questions.find((q) => q.name === field);
  return (
    (question?.kind === "radio" && question.options.find(([key]) => key === value)?.[1]) || value
  );
}

export function joinAnswers(
  data: Partial<Record<Field, string | string[] | undefined>>,
): FormAnswers {
  const answers: FormAnswers = {};
  for (const field of fields) {
    const value = data[field];
    if (!value?.length) continue;
    answers[joinQuestionId(field)] = Array.isArray(value) ? value : stored(field, value);
  }
  return answers;
}
