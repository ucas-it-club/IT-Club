import { useEffect, useState, type FormEvent } from "react";
import { useClub } from "./club-context";
import { BrandButton } from "./BrandButton";
import { DialCodeSelect } from "./DialCodeSelect";
import { SuccessPulse } from "./SuccessPulse";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { loadForm, submitForm } from "@/lib/club/public-api";
import {
  formError,
  badQuestionOf,
  type FormAnswers,
  type FormQuestion,
  type PublicForm,
} from "@/lib/club/forms";

const control =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal";

/** One form at its public link, /f/<slug>. The server checks every answer; the browser only hints. */
export function FormPage({ slug }: { slug: string }) {
  const { lang } = useClub();
  const ar = lang === "ar";
  const pick = (a: string | undefined, e: string | undefined) => (ar ? a : e || a) ?? "";
  const [form, setForm] = useState<PublicForm | null | undefined>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [dials, setDials] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [badQuestion, setBadQuestion] = useState("");
  const [thanks, setThanks] = useState<string | null | undefined>();

  useEffect(() => {
    loadForm(slug).then(setForm, () => setLoadFailed(true));
  }, [slug]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const answers: FormAnswers = {};
    for (const q of form?.questions ?? []) {
      if (q.kind === "checkboxes") {
        answers[q.id] = data.getAll(q.id).map(String);
        continue;
      }
      const value = String(data.get(q.id) ?? "").trim();
      if (!value) continue;
      if (q.kind === "number" || q.kind === "scale") answers[q.id] = Number(value);
      else if (q.kind === "phone")
        answers[q.id] = (dials[q.id] ?? "+970") + value.replace(/^0+/, "");
      else answers[q.id] = value;
    }
    setBusy(true);
    setError("");
    setBadQuestion("");
    try {
      setThanks(await submitForm(slug, answers, String(data.get("website") || "")));
    } catch (caught) {
      setError(formError(caught, ar));
      setBadQuestion(badQuestionOf(caught));
    } finally {
      setBusy(false);
    }
  }

  if (loadFailed || form === null)
    return (
      <p role="alert" className="py-20 text-center">
        {loadFailed
          ? ar
            ? "تعذر تحميل النموذج. حدّث الصفحة وحاول مجددًا."
            : "The form could not be loaded. Refresh and try again."
          : ar
            ? "هذا النموذج غير موجود."
            : "This form does not exist."}
      </p>
    );
  if (!form)
    return (
      <p role="status" className="py-20 text-center">
        {ar ? "جارٍ التحميل…" : "Loading…"}
      </p>
    );

  const field = (q: FormQuestion) => {
    const common = {
      name: q.id,
      required: q.required,
      "aria-invalid": badQuestion === q.id || undefined,
    };
    switch (q.kind) {
      case "long_text":
        return <Textarea {...common} rows={5} maxLength={5000} className="font-normal" />;
      case "multiple_choice":
      case "checkboxes":
        return (
          <div className="space-y-2">
            {q.options?.map((option) => (
              <label key={option} className="flex items-center gap-2 font-normal">
                <input
                  type={q.kind === "checkboxes" ? "checkbox" : "radio"}
                  name={q.id}
                  value={option}
                  required={q.kind === "multiple_choice" && q.required}
                />
                {option}
              </label>
            ))}
          </div>
        );
      case "dropdown":
        return (
          <select {...common} defaultValue="" className={control}>
            <option value="" disabled={q.required}>
              {ar ? "اختر" : "Choose"}
            </option>
            {q.options?.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        );
      case "scale": {
        const steps = Array.from(
          { length: (q.max ?? 5) - (q.min ?? 1) + 1 },
          (_, i) => (q.min ?? 1) + i,
        );
        return (
          <div className="flex flex-wrap gap-4" dir="ltr">
            {steps.map((n) => (
              <label key={n} className="flex flex-col items-center gap-1 font-normal">
                <input type="radio" name={q.id} value={n} required={q.required} />
                {n}
              </label>
            ))}
          </div>
        );
      }
      case "phone":
        return (
          <div className="flex gap-2" dir="ltr">
            <DialCodeSelect
              value={dials[q.id] ?? "+970"}
              onChange={(code) => setDials((d) => ({ ...d, [q.id]: code }))}
              ar={ar}
            />
            <Input {...common} type="tel" inputMode="numeric" pattern="0?[0-9]{7,15}" />
          </div>
        );
      case "email":
        return <Input {...common} type="email" maxLength={254} dir="ltr" />;
      case "student_id":
        return <Input {...common} inputMode="numeric" pattern="[12][0-9]{8}" dir="ltr" />;
      case "number":
        return <Input {...common} type="number" step="any" min={q.min} max={q.max} dir="ltr" />;
      case "date":
        return <Input {...common} type="date" dir="ltr" />;
      default:
        return <Input {...common} maxLength={300} />;
    }
  };

  return (
    <section className="mx-auto max-w-2xl py-8 sm:py-12" aria-labelledby="form-heading">
      <h1 id="form-heading" className="text-3xl font-black sm:text-4xl">
        {pick(form.title, form.title_en)}
      </h1>
      {form.description && (
        <p className="mt-3 whitespace-pre-line leading-8 text-muted-foreground">
          {pick(form.description, form.description_en)}
        </p>
      )}
      {form.state !== "open" ? (
        <p role="status" className="mt-8 rounded-2xl border border-border bg-card p-6">
          {pick(form.closed_message, form.closed_message_en) ||
            (ar ? "هذا النموذج لا يستقبل ردودًا الآن." : "This form is not taking responses.")}
        </p>
      ) : thanks !== undefined ? (
        <SuccessPulse on>
          <p
            role="status"
            className="mt-8 rounded-2xl border border-border bg-card p-6 text-lg font-bold"
          >
            {thanks || (ar ? "وصلنا ردك، شكرًا لك!" : "Got it, thank you!")}
          </p>
        </SuccessPulse>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="mt-8 space-y-6">
          {form.questions?.map((q) => {
            const help = pick(q.help, q.help_en);
            const group =
              q.kind === "multiple_choice" || q.kind === "checkboxes" || q.kind === "scale";
            const Tag = group ? "fieldset" : "label";
            const Title = group ? "legend" : "span";
            return (
              <Tag key={q.id} className="block text-sm font-bold">
                <Title className="mb-2 block">
                  {pick(q.label, q.label_en)}
                  {q.required && (
                    <span aria-hidden="true" className="ms-1 text-destructive">
                      *
                    </span>
                  )}
                </Title>
                {help && (
                  <span className="mb-2 block font-normal text-muted-foreground">{help}</span>
                )}
                {field(q)}
                {badQuestion === q.id && (
                  <span className="mt-1 block font-normal text-destructive">{error}</span>
                )}
              </Tag>
            );
          })}

          {/* Honeypot: hidden from people and assistive tech; bots fill it in. */}
          <div aria-hidden="true" className="absolute -start-[9999px] h-px w-px overflow-hidden">
            <label>
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          {error && (
            <p role="alert" className="text-sm font-bold text-destructive">
              {error}
            </p>
          )}
          <BrandButton type="submit" disabled={busy}>
            {busy ? (ar ? "جارٍ الإرسال…" : "Sending…") : ar ? "إرسال" : "Send"}
          </BrandButton>
        </form>
      )}
    </section>
  );
}
