import Papa from "papaparse";
import { normalizeAdminSearch } from "./admin-search.ts";
import type { FormAnswers, QuestionKind } from "./forms.ts";
import { committeeKey } from "./member-import.ts";

export type BoardQuestion = {
  id: string;
  kind: QuestionKind;
  label: string;
  label_en?: string | null;
  options?: string[] | null;
};

export type BoardForm = {
  id: string;
  kind: "join" | "event" | "other";
  title: string;
  title_en?: string | null;
  questions: BoardQuestion[];
};

export const responseStatuses = {
  new: ["جديد", "New"],
  accepted: ["مقبول", "Accepted"],
  rejected: ["مرفوض", "Rejected"],
} as const;
export type ResponseStatus = keyof typeof responseStatuses;

export type FormResponse = {
  id: string;
  answers: FormAnswers;
  created_at: string;
  status: ResponseStatus;
  is_read: boolean;
};

export type AnswerFilter = {
  value?: string;
  from?: string;
  to?: string;
  gender?: string;
  year?: string;
};

export type ResponseFilters = {
  search: string;
  status: ResponseStatus | "";
  read: "read" | "unread" | "";
  from: string;
  to: string;
  answers: Record<string, AnswerFilter>;
};

export const noFilters: ResponseFilters = {
  search: "",
  status: "",
  read: "",
  from: "",
  to: "",
  answers: {},
};
export const isChoice = (kind: QuestionKind) =>
  ["multiple_choice", "checkboxes", "dropdown", "scale"].includes(kind);

const values = (answer: FormAnswers[string] | undefined) =>
  answer === undefined || answer === "" ? [] : [answer].flat().map(String);

export const answerText = (response: FormResponse, questionId: string) =>
  values(response.answers[questionId]).join("; ");
export const studentIdParts = (id: string) =>
  /^[12]\d{8}$/.test(id) ? { gender: id.slice(0, 1), year: id.slice(1, 5) } : null;
const day = (iso: string) => {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

const within = (date: string, from?: string, to?: string) =>
  (!from || date >= from) && (!to || (date !== "" && date <= to));

function answerMatches(question: BoardQuestion, response: FormResponse, filter: AnswerFilter) {
  const text = answerText(response, question.id);
  if (question.kind === "date") return within(text, filter.from, filter.to);
  if (isChoice(question.kind))
    return !filter.value || values(response.answers[question.id]).includes(filter.value);
  if (filter.gender && studentIdParts(text)?.gender !== filter.gender) return false;
  if (filter.year && studentIdParts(text)?.year !== filter.year) return false;
  return !filter.value || normalizeAdminSearch(text).includes(normalizeAdminSearch(filter.value));
}

export function filterResponses(
  responses: FormResponse[],
  questions: BoardQuestion[],
  filters: ResponseFilters,
) {
  const search = normalizeAdminSearch(filters.search);
  return responses.filter(
    (response) =>
      (!filters.status || response.status === filters.status) &&
      (!filters.read || response.is_read === (filters.read === "read")) &&
      within(day(response.created_at), filters.from, filters.to) &&
      (!search ||
        questions.some((q) => normalizeAdminSearch(answerText(response, q.id)).includes(search))) &&
      questions.every((q) => {
        const filter = filters.answers[q.id];
        return !filter || answerMatches(q, response, filter);
      }),
  );
}
export type ResponseSort = { key: string; desc: boolean };

const compare = (x: string, y: string) => {
  const difference = Number(x) - Number(y);
  return Number.isNaN(difference) ? x.localeCompare(y, undefined, { numeric: true }) : difference;
};

export function sortResponses(responses: FormResponse[], { key, desc }: ResponseSort) {
  const value = (r: FormResponse) =>
    key === "submitted" ? r.created_at : key === "status" ? r.status : answerText(r, key);
  return [...responses].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (!x || !y) return x ? -1 : y ? 1 : 0;
    return compare(x, y) * (desc ? -1 : 1);
  });
}

export type QuestionSummary = {
  answered: number;
  counts?: [string, number][];
  texts?: string[];
};

export function summarize(question: BoardQuestion, responses: FormResponse[]): QuestionSummary {
  const given = responses.map((r) => values(r.answers[question.id])).filter((v) => v.length);
  const answered = given.length;
  if (["short_text", "long_text", "phone", "email"].includes(question.kind))
    return { answered, texts: given.map((v) => v.join("; ")) };

  const all = given.flat();
  const found =
    question.kind === "student_id" ? all.flatMap((id) => studentIdParts(id)?.year ?? []) : all;
  const counts = new Map<string, number>((question.options ?? []).map((option) => [option, 0]));
  if (!question.options) found.sort(compare);
  for (const value of found) counts.set(value, (counts.get(value) ?? 0) + 1);
  return { answered, counts: [...counts] };
}
const formula = /^(?![+-]?\d+(\.\d+)?$)[=+\-@\t\r][\s\S]*$/;
export function responsesCsv(responses: FormResponse[], columns: [string, string][]) {
  const cell = (r: FormResponse, key: string) =>
    key === "submitted" ? r.created_at : key === "status" ? r.status : answerText(r, key);
  return (
    "\u{FEFF}" +
    Papa.unparse(
      {
        fields: columns.map(([heading]) => heading),
        data: responses.map((r) => columns.map(([, key]) => cell(r, key))),
      },
      { escapeFormulae: formula },
    )
  );
}
export function memberFromAnswers(questions: BoardQuestion[], answers: FormAnswers) {
  const first = (kind: QuestionKind) => {
    const question = questions.find((q) => q.kind === kind);
    return question ? String(answers[question.id] ?? "") : "";
  };
  const committee = questions
    .filter((q) => q.kind === "multiple_choice" || q.kind === "dropdown")
    .map((q) => committeeKey(String(answers[q.id] ?? "")))
    .find(Boolean);
  return {
    student_id: first("student_id"),
    whatsapp: first("phone"),
    email: first("email"),
    committee: committee ?? "",
  };
}
