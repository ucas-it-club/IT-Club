/** Forms (#57): what the public page reads from club_form and sends to submit-form. */
export type QuestionKind =
  | "short_text"
  | "long_text"
  | "multiple_choice"
  | "checkboxes"
  | "dropdown"
  | "phone"
  | "email"
  | "student_id"
  | "number"
  | "date"
  | "scale";

export type FormQuestion = {
  id: string;
  kind: QuestionKind;
  label: string;
  label_en?: string;
  help?: string;
  help_en?: string;
  required: boolean;
  options?: string[];
  min?: number;
  max?: number;
};

export type PublicForm = {
  slug: string;
  title: string;
  title_en?: string;
  description?: string;
  description_en?: string;
  closed_message?: string;
  closed_message_en?: string;
  state: "open" | "closed" | "full";
  questions?: FormQuestion[];
};

export type FormAnswers = Record<string, string | number | string[]>;

/** The question a refused submission names, when the server pointed at one. */
export const badQuestionOf = (error: unknown) =>
  error instanceof Error && "question" in error && typeof error.question === "string"
    ? error.question
    : "";

const formErrors: Record<string, [string, string]> = {
  form_invalid: ["راجع الإجابة المحددة.", "Please check the marked answer."],
  form_closed: ["هذا النموذج مغلق.", "This form is closed."],
  form_full: ["اكتمل عدد الردود على هذا النموذج.", "This form has reached its response limit."],
  form_duplicate: [
    "وصلنا رد بهذه البيانات من قبل.",
    "We already have a response with these details.",
  ],
  form_rate_limited: [
    "أرسلت عدة ردود خلال الساعة الأخيرة. حاول لاحقًا.",
    "You have sent several responses in the last hour. Please try again later.",
  ],
  form_not_found: ["هذا النموذج غير موجود.", "This form does not exist."],
  form_rejected: ["تعذر قبول الرد.", "The response could not be accepted."],
};

/** Bilingual message for a refused submission. */
export function formError(error: unknown, ar: boolean) {
  const code = error instanceof Error ? error.message : "";
  const [a, e] = formErrors[code] ?? [
    "تعذر الإرسال. تحقق من اتصالك وحاول مجددًا.",
    "Could not send. Check your connection and try again.",
  ];
  return ar ? a : e;
}
