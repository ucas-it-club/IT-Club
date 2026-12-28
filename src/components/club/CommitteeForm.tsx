import { useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Clapperboard,
  Facebook,
  Handshake,
  Instagram,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { BrandButton } from "./BrandButton";
import { brandButtonClass } from "./brand-button-styles";
import { useClub } from "./club-context";
import { DialCodeSelect } from "./DialCodeSelect";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { aboutStep, committees, type Pair, type Question } from "@/lib/club/committee-forms";
import {
  applicationSchema,
  applicationsOpen,
  inLang,
  majors,
  majorEnglishLabels,
  safeUrl,
  type Lang,
} from "@/lib/club/model";
import { hrefOf } from "@/lib/club/paths";
import { badQuestionOf, formError } from "@/lib/club/forms";
import { joinAnswers, joinFieldOf, joinSlug } from "@/lib/club/join-form";
import { submitForm } from "@/lib/club/public-api";
import { cn } from "@/lib/utils";
import { ZodError } from "zod";

type Values = Record<string, string | string[]>;
type Panel = { id: string; title: Pair; questions: readonly Question[]; scope: string };
const fieldLabels: Record<string, Pair> = {
  fullName: ["الاسم الكامل", "Full name"],
  studentId: ["الرقم الجامعي", "Student ID"],
  study: ["التخصص والسنة الدراسية", "Major and study year"],
  whatsapp: ["رقم الواتساب", "WhatsApp number"],
  email: ["البريد الجامعي", "University email"],
  why: ["سبب الانضمام", "Why you want to join"],
  contribution: ["المساهمة", "Contribution"],
  skills: ["المهارات", "Skills"],
  roles: ["مجال العمل", "Preferred areas"],
  experience: ["الخبرة", "Experience"],
  leadership: ["القيادة", "Leadership"],
  commitment: ["الالتزام", "Commitment"],
  hours: ["الساعات الأسبوعية", "Weekly hours"],
  lateTask: ["التأخر عن التسليم", "Late task"],
  outsidePreference: ["المهمة خارج التفضيل", "Outside preferred area"],
  eventIdea: ["فكرة الفعالية", "Event idea"],
  workshopPrep: ["الاستعداد للورشة", "Workshop preparation"],
  initiative: ["المبادرة", "Initiative"],
  teamIssue: ["التعامل مع العضو غير الملتزم", "Team issue"],
  eventChange: ["التغيير المفاجئ", "Unexpected change"],
  committee: ["اللجنة", "Committee"],
  major: ["التخصص", "Major"],
  studyYear: ["السنة الدراسية", "Study year"],
  skillList: ["المهارات المختارة", "Selected skills"],
  hasExperience: ["سبق المشاركة التطوعية", "Volunteered before"],
  portfolio: ["رابط الأعمال", "Portfolio link"],
};

const fieldsOf = (q: Question) => (q.kind === "study" ? ["major", "studyYear"] : [q.name]);
const hints: Record<string, Pair> = {
  fullName: ["اكتب الاسم من حرفين إلى 200 حرف.", "Enter your name (2 to 200 characters)."],
  studentId: [
    "الرقم الجامعي 9 أرقام ويبدأ بـ 1 أو 2.",
    "The student ID is 9 digits, starting with 1 or 2.",
  ],
  whatsapp: ["رمز الدولة ثم من 8 إلى 16 رقمًا.", "Country code, then 8 to 16 digits."],
  email: [
    "استخدم بريدك الجامعي smail.ucas.edu.ps.",
    "Use your smail.ucas.edu.ps university email.",
  ],
  portfolio: ["يجب أن يبدأ الرابط بـ https://", "The link must start with https://"],
};
const answerHint: Pair = ["اكتب 10 أحرف على الأقل.", "Write at least 10 characters."];

const icons: Record<string, LucideIcon> = {
  activities: Zap,
  media: Clapperboard,
  relations: Handshake,
};
const chooseTitle: Pair = ["أي لجنة تريد الانضمام إليها؟", "Which committee do you want to join?"];

const card = "club-panel mx-auto mt-6 max-w-3xl scroll-mt-24 sm:mt-8";
const closedCard = "club-panel mx-auto mt-6 max-w-2xl p-8 text-center sm:mt-8 sm:p-12";

function JoinClosed({ lang }: { lang: Lang }) {
  const { settings } = useClub();
  const t = inLang(lang);
  const follow = [
    [safeUrl(settings.instagram), Instagram, ["إنستغرام", "Instagram"]],
    [safeUrl(settings.facebook), Facebook, ["فيسبوك", "Facebook"]],
  ] as const;

  return (
    <section className={closedCard}>
      <h1 className="text-balance text-3xl font-extrabold">
        {t(["الانضمام إلى النادي", "Joining the club"])}
      </h1>
      <p className="mx-auto mt-3 max-w-prose text-pretty leading-7 text-muted-foreground">
        {t([
          "باب الانضمام مغلق حاليًا. استخدم الروابط أدناه لتعرف متى يُفتح من جديد.",
          "Applications are closed right now. Use the links below to hear when they open again.",
        ])}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {follow.map(
          ([href, Icon, name]) =>
            href && (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={brandButtonClass("primary")}
              >
                <Icon className="size-4" aria-hidden /> {t(name)}
              </a>
            ),
        )}
        <Link to={hrefOf(lang, "contact")} className={brandButtonClass("outline")}>
          {t(["تواصل معنا", "Contact us"])}
        </Link>
      </div>
    </section>
  );
}

export function ApplicationReceived({ lang, committee }: { lang: Lang; committee: Pair }) {
  const t = inLang(lang);
  return (
    <div role="status" className={cn(card, "p-10 text-center sm:p-14")}>
      <h1 className="text-2xl font-extrabold text-primary">
        {t(["وصل طلبك. شكراً لك!", "Application received. Thank you!"])}
      </h1>
      <p className="mt-3 text-muted-foreground">
        {t([
          `سنراجع طلبك للانضمام إلى لجنة ${committee[0]} ونراسلك على الواتساب أو البريد.`,
          `We'll review your application to the ${committee[1]} committee and contact you by WhatsApp or email.`,
        ])}
      </p>
    </div>
  );
}

export function CommitteeForm() {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  const t = inLang(lang);
  const [cid, setCid] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [study, setStudy] = useState({ major: "", year: "" });
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [dial, setDial] = useState("+970");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [refused, setRefused] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const committee = committees.find((c) => c.id === cid);
  const panelsOf = (c: (typeof committees)[number]): Panel[] =>
    c.steps.map((s, i) => ({ id: `${c.id}:${i}`, scope: c.id, ...s }));
  const flow: Panel[] = [
    { id: "choose", title: chooseTitle, questions: [], scope: "" },
    { id: "about", scope: "", ...aboutStep },
    ...panelsOf(committee ?? committees[0]!),
  ];
  const current = flow[step]!;
  const last = step === flow.length - 1;
  const Forward = ar ? ArrowLeft : ArrowRight;
  const Back = ar ? ArrowRight : ArrowLeft;
  const progress: Pair = [
    `الخطوة ${step + 1} من ${flow.length}`,
    `Step ${step + 1} of ${flow.length}`,
  ];
  const key = (q: Question, scope: string) => (scope ? `${scope}:${q.name}` : q.name);

  function go(to: number) {
    setError("");
    setStep(to);
    requestAnimationFrame(() => {
      heading.current?.focus();
      form.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  function collect(el: HTMLFormElement): Values {
    const values: Values = {
      committee: committee!.id,
      portfolio: "",
      leadership: "",
      experience: "",
      major: study.major,
      studyYear: study.year,
    };
    for (const [k, v] of new FormData(el) as unknown as Iterable<[string, string]>) {
      const [scope, name] = k.includes("__") ? k.split("__") : ["", k];
      if (!scope || scope === cid) values[name!] = v;
    }
    values["whatsapp"] = dial + String(values["whatsapp"] ?? "").replace(/^0+/, "");
    for (const [k, v] of Object.entries(picked))
      if (k.startsWith(`${cid}:`)) values[k.slice(cid!.length + 1)] = v;
    values["skillList"] = picked["skillList"] ?? [];
    const labels = new Map(
      committee!.steps.flatMap((x) =>
        x.questions.flatMap((q) =>
          q.kind === "chips" ? q.options.map((o) => [o[0], o[1]] as const) : [],
        ),
      ),
    );
    values["roles"] = ((values["roles"] as string[] | undefined) ?? []).map(
      (r) => labels.get(r) ?? r,
    );
    return values;
  }

  function stepValid() {
    setError("");
    if (!committee) {
      setError(t(["اختر لجنة للمتابعة.", "Choose a committee to continue."]));
      return false;
    }
    const inputs = form.current?.querySelectorAll<HTMLInputElement>(
      `[data-step="${current.id}"] :is(input,textarea)`,
    );
    for (const el of inputs ?? []) if (!el.reportValidity()) return false;
    for (const q of current.questions) {
      if (q.showWhen && answers[`${current.scope}:${q.showWhen[0]}`] !== q.showWhen[1]) continue;
      if (q.optional) continue;
      if (q.kind === "chips" && !picked[key(q, current.scope)]?.length) {
        setError(t(["اختر خياراً واحداً على الأقل.", "Pick at least one option."]));
        return false;
      }
      if (q.kind === "check" && !checked[key(q, current.scope)]) {
        setError(t(["أكملي الحقول المطلوبة.", "Complete the required fields."]));
        return false;
      }
      if (q.kind === "radio" && !answers[key(q, current.scope)]) {
        setError(t(["اختر إجابة للمتابعة.", "Choose an answer to continue."]));
        return false;
      }
      if (q.kind === "study" && (!study.major || !study.year)) {
        setError(
          t([
            "اختر التخصص والسنة الدراسية للمتابعة.",
            "Select your major and study year to continue.",
          ]),
        );
        return false;
      }
    }
    return schemaValid();
  }

  function schemaValid() {
    const values = collect(form.current!);
    const roles = values["roles"] as string[];
    const result = applicationSchema.safeParse({ ...values, roles: roles.length ? roles : ["-"] });
    if (result.success) return true;
    const wanted = new Set(
      current.questions
        .filter(
          (q) => !q.showWhen || answers[`${current.scope}:${q.showWhen[0]}`] === q.showWhen[1],
        )
        .flatMap(fieldsOf),
    );
    const bad = [
      ...new Set(result.error.issues.map((issue) => String(issue.path[0] ?? ""))),
    ].filter((name) => wanted.has(name));
    if (!bad.length) return true;
    const field = (name: string) =>
      form.current!.querySelector<HTMLInputElement>(
        `[data-step="${current.id}"] [name="${current.scope ? `${current.scope}__` : ""}${name}"]`,
      );
    const input = bad.map(field).find(Boolean);
    if (input) {
      input.setCustomValidity(t(hints[bad[0]!] ?? answerHint));
      input.reportValidity();
      input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
    } else {
      const names = bad.map((name) => fieldLabels[name]?.[ar ? 0 : 1] ?? name);
      setError(ar ? `تحقق من: ${names.join("، ")}.` : `Check: ${names.join(", ")}.`);
    }
    return false;
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!stepValid()) return;
    if (!last) return go(step + 1);
    setBusy(true);
    try {
      const values = collect(e.currentTarget);
      const answers = joinAnswers(applicationSchema.parse(values));
      await submitForm(joinSlug, answers, String(values["website"] ?? ""));
      setDone(true);
    } catch (err) {
      const rejected = joinFieldOf(badQuestionOf(err));
      setError(
        err instanceof ZodError
          ? (() => {
              const names = [...new Set(err.issues.map((issue) => String(issue.path[0] ?? "")))]
                .map((name) => fieldLabels[name]?.[ar ? 0 : 1] ?? name)
                .filter(Boolean);
              return ar
                ? `تحققي من: ${names.join("، ") || "الحقول المطلوبة"}.`
                : `Check: ${names.join(", ") || "the required fields"}.`;
            })()
          : err instanceof Error && err.message === "form_duplicate"
            ? t(["تم استلام طلبك من قبل.", "Your application is already received."])
            : rejected
              ? t([
                  `تحقق من: ${fieldLabels[rejected]![0]}.`,
                  `Check: ${fieldLabels[rejected]![1]}.`,
                ])
              : formError(err, ar),
      );
      if (err instanceof Error && ["form_closed", "form_full"].includes(err.message))
        setRefused(true);
    } finally {
      setBusy(false);
    }
  }

  const optionalTag = (
    <span className="ms-2 font-normal text-muted-foreground">{t(["(اختياري)", "(optional)"])}</span>
  );

  function render(q: Question, scope: string) {
    const k = key(q, scope);
    const inputName = scope ? `${scope}__${q.name}` : q.name;
    if (q.showWhen && answers[`${scope}:${q.showWhen[0]}`] !== q.showWhen[1]) return null;
    if (q.kind === "study")
      return (
        <fieldset key={k} className="sm:col-span-2">
          <legend className="mb-2 text-sm font-bold">{t(q.label)}</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">
              <span className="mb-1.5 block">{t(["التخصص", "Major"])}</span>
              <Select
                name="major"
                value={study.major}
                onValueChange={(major) => setStudy((prev) => ({ ...prev, major }))}
                required
              >
                <SelectTrigger aria-label={t(["التخصص", "Major"])}>
                  <SelectValue placeholder={t(["اختر التخصص", "Select major"])} />
                </SelectTrigger>
                <SelectContent>
                  {majors.map((major) => (
                    <SelectItem key={major} value={major}>
                      {ar ? major : majorEnglishLabels[major]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="text-sm font-medium">
              <span className="mb-1.5 block">{t(["السنة الدراسية", "Study year"])}</span>
              <Select
                name="studyYear"
                value={study.year}
                onValueChange={(year) => setStudy((prev) => ({ ...prev, year }))}
                required
              >
                <SelectTrigger aria-label={t(["السنة الدراسية", "Study year"])}>
                  <SelectValue placeholder={t(["اختر السنة", "Select year"])} />
                </SelectTrigger>
                <SelectContent>
                  {[
                    ["1", "السنة الأولى", "First year"],
                    ["2", "السنة الثانية", "Second year"],
                    ["3", "السنة الثالثة", "Third year"],
                    ["4", "السنة الرابعة", "Fourth year"],
                  ].map(([value, arLabel, enLabel]) => (
                    <SelectItem key={value} value={value!}>
                      {t([arLabel!, enLabel!])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>
        </fieldset>
      );
    if (q.kind === "chips") {
      const on = picked[k] ?? [];
      return (
        <div key={k} className="sm:col-span-2">
          <p className="mb-3 text-sm font-bold">{t(q.label)}</p>
          <div role="group" className="flex flex-wrap gap-2">
            {q.options.map(([opt, a, en]) => (
              <button
                key={opt}
                type="button"
                aria-pressed={on.includes(opt)}
                onClick={() =>
                  setPicked((p) => {
                    const now = p[k] ?? [];
                    return {
                      ...p,
                      [k]: now.includes(opt) ? now.filter((x) => x !== opt) : [...now, opt],
                    };
                  })
                }
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on.includes(opt)
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:border-primary/50",
                )}
              >
                {t([a, en])}
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (q.kind === "check")
      return (
        <label
          key={k}
          className="flex items-start gap-3 rounded-2xl bg-muted/50 p-4 text-sm font-bold sm:col-span-2"
        >
          <Checkbox
            checked={!!checked[k]}
            onCheckedChange={(v) => setChecked((c) => ({ ...c, [k]: v === true }))}
            className="mt-0.5"
          />
          {t(q.label)}
        </label>
      );
    if (q.kind === "radio")
      return (
        <fieldset key={k} className="sm:col-span-2">
          <legend className="mb-3 text-sm font-bold">{t(q.label)}</legend>
          <input type="hidden" name={inputName} value={answers[k] ?? ""} required />
          <div role="radiogroup" aria-label={t(q.label)} className="flex flex-wrap gap-2">
            {q.options.map(([value, arLabel, enLabel]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={answers[k] === value}
                onClick={() => setAnswers((prev) => ({ ...prev, [k]: value }))}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-bold",
                  answers[k] === value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:border-primary/50",
                )}
              >
                {t([arLabel, enLabel])}
              </button>
            ))}
          </div>
        </fieldset>
      );
    if (q.kind === "phone")
      return (
        <div key={k} className="sm:col-span-2">
          <label htmlFor={inputName} className="mb-2 block text-sm font-bold">
            {t(q.label)}
          </label>
          <div dir="ltr" className="flex gap-2">
            <DialCodeSelect value={dial} onChange={setDial} ar={ar} />
            <Input
              id={inputName}
              name={inputName}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              required
              pattern="[0-9]{6,12}"
              maxLength={12}
              placeholder={dial === "+970" ? "59XXXXXXX" : ""}
              title={t(["أرقام فقط بدون رمز الدولة", "Digits only, without the country code"])}
              onInput={(e) => (e.currentTarget.value = e.currentTarget.value.replace(/\D/g, ""))}
            />
          </div>
        </div>
      );
    return (
      <label key={k} className="block text-sm font-bold sm:col-span-2">
        <span className="mb-2 block">
          {t(q.label)}
          {q.optional && optionalTag}
        </span>
        {q.kind === "area" ? (
          <Textarea
            name={inputName}
            required={!q.optional}
            placeholder={q.hint}
            maxLength={1000}
            rows={q.rows ?? 4}
            className="resize-y leading-7"
          />
        ) : (
          <Input
            name={inputName}
            required={!q.optional}
            placeholder={q.hint}
            {...q.props}
            onBlur={
              q.props?.["type"] === "url"
                ? (e) => {
                    const v = e.currentTarget.value.trim();
                    if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v))
                      e.currentTarget.value = `https://${v}`;
                  }
                : undefined
            }
          />
        )}
      </label>
    );
  }

  if (done) return <ApplicationReceived lang={lang} committee={committee!.name} />;

  if (!applicationsOpen(settings) || refused) return <JoinClosed lang={lang} />;

  const panels: Panel[] = [
    { id: "about", scope: "", ...aboutStep },
    ...committees.flatMap(panelsOf),
  ];
  const panelClass =
    "grid gap-5 sm:grid-cols-2 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2";

  return (
    <form
      method="post"
      ref={form}
      noValidate
      onSubmit={submit}
      aria-busy={busy}
      className={cn(card, "p-5 pt-8 sm:p-8 sm:pt-10")}
    >
      <header className="mb-6">
        <h1 className="text-sm font-bold text-muted-foreground">
          {committee && step > 0
            ? ar
              ? `لجنة ${committee.name[0]}`
              : `${committee.name[1]} committee`
            : t(["الانضمام إلى النادي", "Join the club"])}
        </h1>
        <h2 ref={heading} tabIndex={-1} className="mt-2 text-3xl font-extrabold outline-none">
          {t(current.title)}
        </h2>
        {step > 0 && (
          <div
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={flow.length}
            aria-valuenow={step + 1}
            aria-label={t(progress)}
            className="mt-5 flex gap-2"
          >
            {flow.map((_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors duration-300",
                  i <= step ? "bg-primary" : "bg-muted",
                )}
              />
            ))}
          </div>
        )}
        {step > 0 && <p className="mt-2 text-xs text-muted-foreground">{t(progress)}</p>}
        {step > 1 && <p className="mt-1 text-xs text-muted-foreground">اكتب إجاباتك بالعربية.</p>}
      </header>

      <div data-step="choose" hidden={step !== 0} className={panelClass}>
        <RadioGroup
          value={cid ?? ""}
          onValueChange={(id) => {
            setCid(id);
            setError("");
          }}
          dir={ar ? "rtl" : "ltr"}
          aria-label={t(chooseTitle)}
          className="grid-cols-1 gap-2 sm:col-span-2 sm:grid-cols-3 sm:gap-3"
        >
          {committees.map((c) => {
            const Icon = icons[c.id] ?? Handshake;
            const on = c.id === cid;
            const id = `committee-${c.id}`;
            return (
              <label
                key={c.id}
                className={cn(
                  "club-shape relative flex cursor-pointer items-center gap-3 border-2 px-3 py-2.5 text-start transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring sm:flex-col sm:gap-1.5 sm:px-4 sm:py-3 sm:text-center",
                  on
                    ? "border-primary bg-primary/10"
                    : "border-border bg-background hover-gradient-outline",
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span id={`${id}-name`} className="block font-extrabold sm:text-lg">
                    {t(c.name)}
                  </span>
                  <span
                    id={`${id}-blurb`}
                    className="block text-sm text-pretty text-muted-foreground sm:mt-0.5"
                  >
                    {t(c.blurb)}
                  </span>
                </span>
                <RadioGroupItem
                  value={c.id}
                  aria-labelledby={`${id}-name`}
                  aria-describedby={`${id}-blurb`}
                  className="size-5 shrink-0 focus-visible:ring-0 sm:absolute sm:end-3 sm:top-3"
                />
              </label>
            );
          })}
        </RadioGroup>
        <p className="text-center text-sm text-muted-foreground sm:col-span-2">
          {t([
            "تستطيع الرجوع وتغيير اللجنة في أي وقت.",
            "You can come back and switch committee any time.",
          ])}
        </p>
      </div>

      {panels.map((p) => (
        <div key={p.id} data-step={p.id} hidden={current.id !== p.id} className={panelClass}>
          {p.questions.map((q) => render(q, p.scope))}
        </div>
      ))}

      <div aria-hidden="true" className="absolute -start-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-primary/30 bg-primary/5 p-4 text-primary"
        >
          {error}
        </p>
      )}

      <aside className="club-shape mt-6 bg-background/60 p-4 text-sm leading-7 text-muted-foreground sm:col-span-2">
        {t([
          "طبيعة العمل التطوعي: العمل ضمن النادي التكنولوجي هو عمل تطوعي لا يُقدَّم مقابل أجر مادي، بل يقوم على التعاون والعطاء وتحمل المسؤولية، والمساهمة في تطوير البيئة الجامعية وتقديم ما ينفع الطلاب.",
          "Volunteer work: work in the IT Club is unpaid. It is based on cooperation, giving, responsibility, and contributing to a better university environment through work that benefits students.",
        ])}
      </aside>

      <div className="mt-8 flex items-center justify-between gap-3">
        {step > 0 ? (
          <BrandButton type="button" variant="ghost" onClick={() => go(step - 1)}>
            <Back className="size-4" aria-hidden /> {t(["السابق", "Back"])}
          </BrandButton>
        ) : (
          <span />
        )}
        <BrandButton type="submit" disabled={busy}>
          {last
            ? busy
              ? t(["جارٍ الإرسال…", "Sending…"])
              : t(["إرسال الطلب", "Submit"])
            : t(["التالي", "Next"])}
          {!last && <Forward className="size-4" aria-hidden />}
        </BrandButton>
      </div>
    </form>
  );
}
