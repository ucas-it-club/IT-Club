import type { FormAnswers } from "./forms.ts";
import { committees, type Question } from "./committee-forms.ts";
import { committees as committeeNames } from "./model.ts";

export const joinSlug = "committee-application";

const questionNumbers = {
  committee: 1,
  fullName: 2,
  studentId: 3,
  whatsapp: 4,
  email: 5,
  major: 6,
  studyYear: 7,
  skillList: 8,
  skills: 9,
  why: 10,
  contribution: 11,
  hasExperience: 12,
  experience: 13,
  roles: 14,
  portfolio: 15,
  leadership: 16,
  commitment: 17,
  hours: 18,
  lateTask: 19,
  outsidePreference: 20,
  eventIdea: 21,
  workshopPrep: 22,
  initiative: 23,
  teamIssue: 24,
  eventChange: 25,
} as const;
type Field = keyof typeof questionNumbers;
const fields = Object.keys(questionNumbers) as Field[];

export const joinQuestionId = (field: Field) =>
  `60000000-0000-4000-8000-${String(questionNumbers[field]).padStart(12, "0")}`;

export const joinFieldOf = (questionId: string) =>
  fields.find((field) => joinQuestionId(field) === questionId);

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
