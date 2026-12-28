import { useEffect, useState, type FormEvent } from "react";
import { Navigate } from "@tanstack/react-router";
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
import { joinSlug } from "@/lib/club/join-form";
import { pick } from "@/lib/club/model";
import { hrefOf } from "@/lib/club/paths";

const control =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal";

export function FormPage({ slug }: { slug: string }) {
  const { lang } = useClub();
  const ar = lang === "ar";
  const [form, setForm] = useState<PublicForm | null | undefined>();
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (slug !== joinSlug) loadForm(slug).then(setForm, () => setLoadFailed(true));
  }, [slug]);
  if (slug === joinSlug) return <Navigate to={hrefOf(lang, "join")} replace />;
  if (loadFailed || !form) return <FormStatus form={form} failed={loadFailed} />;

  return (
    <section className="club-panel mx-auto max-w-2xl p-5 sm:p-8" aria-labelledby="form-heading">
      <h1 id="form-heading" className="text-2xl font-black text-primary sm:text-3xl">
        {pick(lang, form.title, form.title_en)}
      </h1>
      {pick(lang, form.description, form.description_en) && (
        <p className="mt-3 whitespace-pre-line leading-8 text-muted-foreground">
          {pick(lang, form.description, form.description_en)}
        </p>
      )}
      <FormFields form={form} />
    </section>
  );
}
export function FormStatus({
  form,
  failed,
}: {
  form: PublicForm | null | undefined;
  failed: boolean;
}) {
  const { lang } = useClub();
  const ar = lang === "ar";
  if (failed || form === null)
    return (
      <p role="alert" className="py-20 text-center">
        {failed
          ? ar
            ? "تعذر تحميل النموذج. حدّث الصفحة وحاول مجددًا."
            : "The form could not be loaded. Refresh and try again."
          : ar
            ? "هذا النموذج غير موجود."
            : "This form does not exist."}
      </p>
    );
  return (
    <p role="status" className="py-20 text-center">
      {ar ? "جارٍ التحميل…" : "Loading…"}
    </p>
  );
}
export function FormFields({ form }: { form: PublicForm }) {
  const { lang } = useClub();
  const ar = lang === "ar";
  const shown = (a: string | undefined, e: string | undefined) => pick(lang, a, e);
  const [dials, setDials] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [badQuestion, setBadQuestion] = useState("");
  const [thanks, setThanks] = useState<string | null | undefined>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const answers: FormAnswers = {};
    for (const q of form.questions ?? []) {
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
      setThanks(await submitForm(form.slug, answers, String(data.get("website") || "")));
    } catch (caught) {
      setError(formError(caught, ar));
      setBadQuestion(badQuestionOf(caught));
    } finally {
      setBusy(false);
    }
  }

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
              <label
                key={option}
                className="club-shape flex min-h-11 items-center gap-3 bg-background/60 px-3 font-normal has-[:checked]:bg-primary/15"
              >
                <input
                  className="size-4 shrink-0 accent-primary"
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
          <div className="flex w-fit flex-wrap gap-2" dir="ltr">
            {steps.map((n) => (
              <label
                key={n}
                className="club-shape flex min-h-14 min-w-11 flex-col items-center justify-center gap-1 bg-background/60 font-normal has-[:checked]:bg-primary/15"
              >
                <input
                  type="radio"
                  className="size-4 accent-primary"
                  name={q.id}
                  value={n}
                  required={q.required}
                />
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
    <>
      {form.state !== "open" ? (
        <p role="status" className="club-shape mt-8 bg-background/60 p-6">
          {shown(form.closed_message, form.closed_message_en) ||
            (ar ? "هذا النموذج لا يستقبل ردودًا الآن." : "This form is not taking responses.")}
        </p>
      ) : thanks !== undefined ? (
        <SuccessPulse on>
          <p role="status" className="club-shape mt-8 bg-background/60 p-6 text-lg font-bold">
            {thanks || (ar ? "وصلنا ردك، شكرًا لك!" : "Got it, thank you!")}
          </p>
        </SuccessPulse>
      ) : (
        <form method="post" onSubmit={(e) => void submit(e)} className="mt-8 space-y-6">
          {form.questions?.map((q) => {
            const help = shown(q.help, q.help_en);
            const group =
              q.kind === "multiple_choice" || q.kind === "checkboxes" || q.kind === "scale";
            const Tag = group ? "fieldset" : "label";
            const Title = group ? "legend" : "span";
            return (
              <Tag key={q.id} className="block text-sm font-bold">
                <Title className="mb-2 block">
                  {shown(q.label, q.label_en)}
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
    </>
  );
}
