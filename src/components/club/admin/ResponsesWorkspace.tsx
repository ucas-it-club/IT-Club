import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Download, Mail, MailOpen, UserPlus } from "lucide-react";
import { BrandButton } from "../BrandButton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { canManageMember, isSuperAdmin } from "@/lib/club/admin-access";
import {
  answerText,
  applicationRecord,
  forMember,
  filterResponses,
  isChoice,
  noFilters,
  planApplications,
  responsesCsv,
  responseStatuses,
  sortResponses,
  summarize,
  type AnswerFilter,
  type ResponseForm,
  type ResponseQuestion,
  type FormResponse,
  type ResponseFilters,
  type ResponseSort,
  type ResponseStatus,
} from "@/lib/club/form-responses";
import { planImport, type ImportState } from "@/lib/club/member-update";
import { inLang, pick } from "@/lib/club/model";
import { formResponsesKey, refreshMembers, responseFormsKey } from "@/lib/club/admin-queries";
import { useClub } from "../club-context";
import { ImportChanges } from "./MemberImport";
import {
  importMembers,
  loadFormResponses,
  loadImportState,
  loadResponseForms,
  updateResponses,
} from "@/lib/club/supabase";

type Lang = "ar" | "en";
const importStateKey = ["member-import-state"] as const;

const formTitle = (form: ResponseForm, lang: Lang) =>
  pick(lang, form.title, form.title_en ?? undefined);
const questionLabel = (q: ResponseQuestion, lang: Lang) =>
  pick(lang, q.label, q.label_en ?? undefined);

function Choice({
  label,
  value,
  onChange,
  options,
  ar,
  all,
  hideLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [string, string][];
  ar: boolean;
  all?: string;
  hideLabel?: boolean;
}) {
  return (
    <label className="grid gap-1 text-sm font-bold">
      <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
      <Select
        value={value || (all === undefined ? "" : "*")}
        onValueChange={(next) => onChange(next === "*" ? "" : next)}
      >
        <SelectTrigger className="min-w-32" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent dir={ar ? "rtl" : "ltr"}>
          {all !== undefined && <SelectItem value="*">{all}</SelectItem>}
          {options.map(([key, name]) => (
            <SelectItem key={key} value={key}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

export function ResponsesWorkspace({ ar, role }: { ar: boolean; role: string }) {
  const lang: Lang = ar ? "ar" : "en";
  const t = inLang(lang);
  const [chosen, setChosen] = useState("");
  const forms = useQuery({ queryKey: responseFormsKey, queryFn: loadResponseForms });
  const form = forms.data?.find((f) => f.id === chosen) ?? forms.data?.[0];

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold">{t(["ردود النماذج", "Form responses"])}</h2>
      {forms.isPending && <p role="status">{t(["جارٍ التحميل…", "Loading…"])}</p>}
      {forms.error && (
        <p role="alert" className="text-primary">
          {t([
            "تعذر تحميل النماذج. تحقق من الصلاحية والاتصال.",
            "Could not load forms. Check access and connection.",
          ])}
        </p>
      )}
      {forms.data?.length === 0 && (
        <p className="text-muted-foreground">{t(["لا توجد نماذج بعد.", "No forms yet."])}</p>
      )}
      {form && (
        <>
          <Choice
            label={t(["النموذج", "Form"])}
            value={form.id}
            onChange={setChosen}
            options={forms.data!.map((f) => [f.id, formTitle(f, lang)])}
            ar={ar}
          />
          <ResponsePanel key={form.id} form={form} ar={ar} role={role} />
        </>
      )}
    </section>
  );
}

function ResponsePanel({ form, ar, role }: { form: ResponseForm; ar: boolean; role: string }) {
  const lang: Lang = ar ? "ar" : "en";
  const t = inLang(lang);
  const queryClient = useQueryClient();
  const queryKey = formResponsesKey(form.id);
  const { data, error, isPending } = useQuery({
    queryKey,
    queryFn: () => loadFormResponses(form.id),
  });
  const [view, setView] = useState<"responses" | "summary">("responses");
  const [filters, setFilters] = useState<ResponseFilters>(noFilters);
  const [sort, setSort] = useState<ResponseSort>({ key: "submitted", desc: true });
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [adding, setAdding] = useState<FormResponse | null>(null);
  const [notice, setNotice] = useState("");
  const [bulk, setBulk] = useState<ReturnType<typeof planApplications> | null>(null);
  const { committees } = useClub();

  const columns: [string, string][] = [
    [t(["وقت الإرسال", "Submitted"]), "submitted"],
    [t(["الحالة", "Status"]), "status"],
    ...form.questions.map((q): [string, string] => [questionLabel(q, lang), q.id]),
  ];
  const visible = columns.filter(([, key]) => !hidden.has(key));
  const shown = sortResponses(filterResponses(data ?? [], form.questions, filters), sort);
  const picked = shown.filter((r) => selected.has(r.id)).map((r) => r.id);
  const statusOptions = Object.entries(responseStatuses).map(([key, names]): [string, string] => [
    key,
    t(names),
  ]);

  const set = (change: Partial<ResponseFilters>) => {
    setSelected(new Set());
    setFilters((old) => ({ ...old, ...change }));
  };
  const setAnswer = (id: string, change: AnswerFilter) => {
    setSelected(new Set());
    setFilters((old) => ({
      ...old,
      answers: { ...old.answers, [id]: { ...old.answers[id], ...change } },
    }));
  };
  const toggle = (old: ReadonlySet<string>, id: string) => {
    const next = new Set(old);
    if (!next.delete(id)) next.add(id);
    return next;
  };

  async function change(ids: string[], values: Parameters<typeof updateResponses>[1]) {
    setBusy(true);
    setFailure("");
    try {
      await updateResponses(ids, values);
    } catch {
      setFailure(
        t([
          "تعذر حفظ التغيير. تحقق من الصلاحية والاتصال.",
          "Could not save the change. Check access and connection.",
        ]),
      );
    } finally {
      await queryClient.invalidateQueries({ queryKey });
      setBusy(false);
    }
  }

  async function acceptAll(responses: FormResponse[]) {
    setBusy(true);
    setFailure("");
    setNotice("");
    try {
      const plan = planApplications(
        responses,
        form.questions,
        await loadImportState(isSuperAdmin(role)),
        { role, committees },
      );
      if (plan.patches.length) setBulk(plan);
      else await saveAccepted(plan);
    } catch {
      acceptFailed();
    } finally {
      setBusy(false);
    }
  }

  const acceptFailed = () =>
    setFailure(
      t([
        "لم يكتمل القبول. تحقق من الاتصال ثم أعد المحاولة، ولن يتكرر أي عضو.",
        "Accepting did not finish. Check the connection and retry; no member is added twice.",
      ]),
    );

  async function saveAccepted(plan: ReturnType<typeof planApplications>) {
    setBusy(true);
    try {
      if (plan.patches.length) {
        await importMembers(plan.patches);
        await refreshMembers(queryClient);
      }
      if (plan.accept.length) await updateResponses(plan.accept, { status: "accepted" });
      const done = [
        ar ? `قُبل ${plan.accept.length}.` : `${plan.accept.length} accepted.`,
        plan.unknownSkills.length
          ? (ar ? "مهارات ليست في القائمة ولم تُنسخ: " : "Skills not on the list, not copied: ") +
            plan.unknownSkills.join(ar ? "، " : ", ")
          : "",
      ];
      setNotice(done.filter(Boolean).join(" "));
      if (plan.held.length)
        setFailure(
          (ar
            ? "لم يُقبل، اقبل كل رد على حدة لمراجعته: "
            : "Not accepted, accept each on its own to review it: ") +
            plan.held.join(ar ? "، " : ", "),
        );
    } catch {
      acceptFailed();
    } finally {
      await queryClient.invalidateQueries({ queryKey });
      setBusy(false);
    }
  }

  function download() {
    const url = URL.createObjectURL(
      new Blob([responsesCsv(shown, visible)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${formTitle(form, lang)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (isPending) return <p role="status">{t(["جارٍ التحميل…", "Loading…"])}</p>;
  if (error)
    return (
      <p role="alert" className="text-primary">
        {t([
          "تعذر تحميل الردود. تحقق من الصلاحية والاتصال.",
          "Could not load responses. Check access and connection.",
        ])}
      </p>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["responses", ["الردود", "Responses"]],
            ["summary", ["الملخص", "Summary"]],
          ] as const
        ).map(([key, names]) => (
          <BrandButton
            key={key}
            type="button"
            size="sm"
            variant={view === key ? "primary" : "outline"}
            aria-pressed={view === key}
            onClick={() => setView(key)}
          >
            {t(names)}
          </BrandButton>
        ))}
        <BrandButton
          type="button"
          size="sm"
          variant="outline"
          disabled={!shown.length}
          onClick={download}
        >
          <Download size={16} aria-hidden />
          {t(["تنزيل CSV", "Download CSV"])}
        </BrandButton>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-56 flex-1 gap-1 text-sm font-bold">
          <span>{t(["بحث في كل الإجابات", "Search all answers"])}</span>
          <Input
            type="search"
            value={filters.search}
            onChange={(e) => set({ search: e.target.value })}
          />
        </label>
        <Choice
          label={t(["الحالة", "Status"])}
          value={filters.status}
          onChange={(status) => set({ status: status as ResponseStatus | "" })}
          options={statusOptions}
          all={t(["الكل", "All"])}
          ar={ar}
        />
        <Choice
          label={t(["القراءة", "Read"])}
          value={filters.read}
          onChange={(read) => set({ read: read as ResponseFilters["read"] })}
          options={[
            ["unread", t(["غير مقروء", "Unread"])],
            ["read", t(["مقروء", "Read"])],
          ]}
          all={t(["الكل", "All"])}
          ar={ar}
        />
        <DateRange
          label={t(["تاريخ الإرسال", "Submitted"])}
          from={filters.from}
          to={filters.to}
          onChange={set}
          t={t}
        />
      </div>

      <details className="rounded-2xl border border-border p-4">
        <summary className="cursor-pointer font-bold">
          {t(["تصفية حسب السؤال", "Filter by question"])}
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {form.questions.map((q) => {
            const value = filters.answers[q.id] ?? {};
            const label = questionLabel(q, lang);
            if (q.kind === "date")
              return (
                <DateRange
                  key={q.id}
                  label={label}
                  from={value.from ?? ""}
                  to={value.to ?? ""}
                  onChange={(range) => setAnswer(q.id, range)}
                  t={t}
                />
              );
            if (isChoice(q.kind)) {
              const options = q.options ?? summarize(q, data ?? []).counts!.map(([v]) => v);
              return (
                <Choice
                  key={q.id}
                  label={label}
                  value={value.value ?? ""}
                  onChange={(next) => setAnswer(q.id, { value: next })}
                  options={options.map((o) => [o, o])}
                  all={t(["الكل", "All"])}
                  ar={ar}
                />
              );
            }
            return (
              <div key={q.id} className="space-y-2">
                <label className="grid gap-1 text-sm font-bold">
                  <span>
                    {label} {t(["(يحتوي على)", "(contains)"])}
                  </span>
                  <Input
                    value={value.value ?? ""}
                    onChange={(e) => setAnswer(q.id, { value: e.target.value })}
                  />
                </label>
                {q.kind === "student_id" && (
                  <div className="flex flex-wrap gap-2">
                    <Choice
                      label={t(["رقم الجنس", "Gender digit"])}
                      value={value.gender ?? ""}
                      onChange={(gender) => setAnswer(q.id, { gender })}
                      options={[
                        ["1", "1"],
                        ["2", "2"],
                      ]}
                      all={t(["الكل", "All"])}
                      ar={ar}
                    />
                    <Choice
                      label={t(["سنة الالتحاق", "Intake year"])}
                      value={value.year ?? ""}
                      onChange={(year) => setAnswer(q.id, { year })}
                      options={summarize(q, data ?? []).counts!.map(([y]) => [y, y])}
                      all={t(["الكل", "All"])}
                      ar={ar}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </details>

      <details className="rounded-2xl border border-border p-4">
        <summary className="cursor-pointer font-bold">{t(["الأعمدة", "Columns"])}</summary>
        <div className="mt-3 flex flex-wrap gap-4">
          {columns.map(([label, key]) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={!hidden.has(key)}
                onCheckedChange={() => setHidden((old) => toggle(old, key))}
              />
              {label}
            </label>
          ))}
        </div>
      </details>

      <p role="status" className="text-sm text-muted-foreground">
        {ar
          ? `${shown.length} من ${data.length} رد`
          : `${shown.length} of ${data.length} responses`}
      </p>
      {failure && (
        <p role="alert" className="text-primary">
          {failure}
        </p>
      )}
      {notice && (
        <p role="status" className="font-bold text-primary">
          {notice}
        </p>
      )}

      {view === "summary" ? (
        <ResponseSummary questions={form.questions} responses={shown} ar={ar} />
      ) : (
        <>
          {picked.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-secondary p-3">
              <strong className="text-sm">
                {ar ? `المحدد: ${picked.length}` : `${picked.length} selected`}
              </strong>
              {(
                [
                  [["تعليم كمقروء", "Mark read"], { is_read: true }],
                  [["تعليم كغير مقروء", "Mark unread"], { is_read: false }],
                  [["قبول", "Accept"], { status: "accepted" }],
                  [["رفض", "Reject"], { status: "rejected" }],
                  [["إعادة إلى جديد", "Back to new"], { status: "new" }],
                ] as const
              ).map(([names, values]) => (
                <BrandButton
                  key={names[1]}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void (form.kind === "join" && "status" in values && values.status === "accepted"
                      ? acceptAll(shown.filter((r) => selected.has(r.id)))
                      : change(picked, values))
                  }
                >
                  {t(names)}
                </BrandButton>
              ))}
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-start">
                  <Checkbox
                    aria-label={t(["تحديد كل الظاهر", "Select all shown"])}
                    checked={shown.length > 0 && picked.length === shown.length}
                    onCheckedChange={(on) =>
                      setSelected(new Set(on === true ? shown.map((r) => r.id) : []))
                    }
                  />
                </TableHead>
                <TableHead className="text-start">
                  <span className="sr-only">{t(["القراءة", "Read"])}</span>
                </TableHead>
                {visible.map(([label, key]) => (
                  <TableHead
                    key={key}
                    className="text-start"
                    aria-sort={
                      sort.key === key ? (sort.desc ? "descending" : "ascending") : undefined
                    }
                  >
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-start"
                      onClick={() => setSort({ key, desc: sort.key === key && !sort.desc })}
                    >
                      {label}
                      {sort.key === key &&
                        (sort.desc ? (
                          <ArrowDown size={14} aria-hidden />
                        ) : (
                          <ArrowUp size={14} aria-hidden />
                        ))}
                    </button>
                  </TableHead>
                ))}
                {form.kind === "join" && (
                  <TableHead>
                    <span className="sr-only">{t(["إجراءات", "Actions"])}</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((response) => (
                <TableRow
                  key={response.id}
                  data-state={selected.has(response.id) ? "selected" : undefined}
                  className={response.is_read ? undefined : "font-bold"}
                >
                  <TableCell>
                    <Checkbox
                      aria-label={t(["تحديد الرد", "Select response"])}
                      checked={selected.has(response.id)}
                      onCheckedChange={() => setSelected((old) => toggle(old, response.id))}
                    />
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={
                        response.is_read
                          ? t(["تعليم كغير مقروء", "Mark unread"])
                          : t(["تعليم كمقروء", "Mark read"])
                      }
                      onClick={() => void change([response.id], { is_read: !response.is_read })}
                    >
                      {response.is_read ? (
                        <MailOpen size={16} aria-hidden />
                      ) : (
                        <Mail size={16} className="text-primary" aria-hidden />
                      )}
                    </button>
                  </TableCell>
                  {visible.map(([label, key]) => (
                    <TableCell key={key} className="max-w-80 align-top">
                      {key === "submitted" ? (
                        <time dateTime={response.created_at} className="whitespace-nowrap">
                          {new Date(response.created_at).toLocaleString(ar ? "ar" : "en-GB")}
                        </time>
                      ) : key === "status" ? (
                        <Choice
                          label={label}
                          hideLabel
                          value={response.status}
                          onChange={(status) => {
                            if (form.kind === "join" && status === "accepted") {
                              setNotice("");
                              setAdding(response);
                            } else void change([response.id], { status: status as ResponseStatus });
                          }}
                          options={statusOptions}
                          ar={ar}
                        />
                      ) : (
                        <span className="block whitespace-pre-wrap break-words" dir="auto">
                          {answerText(response, key)}
                        </span>
                      )}
                    </TableCell>
                  ))}
                  {form.kind === "join" && (
                    <TableCell>
                      {response.status === "accepted" && (
                        <BrandButton
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setNotice("");
                            setAdding(response);
                          }}
                        >
                          <UserPlus size={16} aria-hidden />
                          {t(["إضافة كعضو", "Add as member"])}
                        </BrandButton>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}

      {bulk && (
        <AlertDialog open onOpenChange={(open) => !open && setBulk(null)}>
          <AlertDialogContent dir={ar ? "rtl" : "ltr"}>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {ar
                  ? `إضافة أعضاء جدد: ${bulk.patches.length}`
                  : `Create ${bulk.patches.length} new member${bulk.patches.length === 1 ? "" : "s"}?`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t([
                  "لا يمكن التراجع عن إضافة الأعضاء من هنا.",
                  "Adding members cannot be undone from here.",
                ])}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t(["إلغاء", "Cancel"])}</AlertDialogCancel>
              <AlertDialogAction onClick={() => void saveAccepted(bulk)}>
                {t(["قبول", "Accept"])}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      <Dialog open={adding !== null} onOpenChange={(open) => !open && setAdding(null)}>
        <DialogContent dir={ar ? "rtl" : "ltr"} className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t(["إضافة كعضو", "Add as member"])}</DialogTitle>
          </DialogHeader>
          {adding && (
            <AddMember
              form={form}
              response={adding}
              ar={ar}
              role={role}
              onDone={(message) => {
                setAdding(null);
                setNotice(message);
                void queryClient.invalidateQueries({ queryKey });
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DateRange({
  label,
  from,
  to,
  onChange,
  t,
}: {
  label: string;
  from: string;
  to: string;
  onChange: (range: { from?: string; to?: string }) => void;
  t: (pair: readonly [string, string]) => string;
}) {
  return (
    <fieldset className="grid gap-1 text-sm font-bold">
      <legend>{label}</legend>
      <div className="flex flex-wrap gap-2">
        <Input
          type="date"
          className="w-40"
          aria-label={`${label}: ${t(["من", "from"])}`}
          value={from}
          onChange={(e) => onChange({ from: e.target.value })}
        />
        <Input
          type="date"
          className="w-40"
          aria-label={`${label}: ${t(["إلى", "to"])}`}
          value={to}
          onChange={(e) => onChange({ to: e.target.value })}
        />
      </div>
    </fieldset>
  );
}

export function ResponseSummary({
  questions,
  responses,
  ar,
}: {
  questions: ResponseQuestion[];
  responses: FormResponse[];
  ar: boolean;
}) {
  const lang: Lang = ar ? "ar" : "en";
  return (
    <ul className="space-y-3">
      {questions.map((q) => {
        const { answered, counts, texts } = summarize(q, responses);
        const most = Math.max(1, ...(counts ?? []).map(([, n]) => n));
        return (
          <li key={q.id} className="rounded-2xl border border-border p-4">
            <h3 className="font-bold">{questionLabel(q, lang)}</h3>
            <p className="text-sm text-muted-foreground">
              {ar ? `أجاب ${answered}` : `${answered} answered`}
              {q.kind === "student_id" && (ar ? " · حسب سنة الالتحاق" : " · by intake year")}
            </p>
            {counts && (
              <dl className="mt-3 space-y-2">
                {counts.map(([value, count]) => (
                  <div key={value}>
                    <div className="flex justify-between gap-3 text-sm">
                      <dt dir="auto">{value}</dt>
                      <dd>
                        {count} ({answered ? Math.round((count / answered) * 100) : 0}%)
                      </dd>
                    </div>
                    <div className="h-2 rounded-full bg-muted" aria-hidden>
                      <div
                        className="h-2 rounded-full bg-primary"
                        style={{ width: `${(count / most) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </dl>
            )}
            {texts && texts.length > 0 && (
              <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto text-sm">
                {texts.map((text, index) => (
                  <li key={index} dir="auto" className="whitespace-pre-wrap break-words">
                    {text}
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function AddMember(props: {
  form: ResponseForm;
  response: FormResponse;
  ar: boolean;
  role: string;
  onDone: (message: string) => void;
}) {
  const t = inLang(props.ar ? "ar" : "en");
  const superAdmin = isSuperAdmin(props.role);
  const state = useQuery({
    queryKey: importStateKey,
    queryFn: () => loadImportState(superAdmin),
    gcTime: 0,
  });
  if (state.data) return <AcceptForm {...props} state={state.data} />;
  return state.error ? (
    <p role="alert" className="text-primary">
      {t([
        "تعذر تحميل الأعضاء. تحقق من الصلاحية والاتصال.",
        "Could not load members. Check access and connection.",
      ])}
    </p>
  ) : (
    <p role="status">{t(["جارٍ التحميل…", "Loading…"])}</p>
  );
}

export function AcceptForm({
  form,
  response,
  ar,
  role,
  state,
  onDone,
}: {
  form: ResponseForm;
  response: FormResponse;
  ar: boolean;
  role: string;
  state: ImportState;
  onDone: (message: string) => void;
}) {
  const lang: Lang = ar ? "ar" : "en";
  const t = inLang(lang);
  const { committees } = useClub();
  const queryClient = useQueryClient();
  const [{ record, unknownSkills }] = useState(() =>
    applicationRecord(form.questions, response.answers, state),
  );
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const filled = forMember(
    { ...record, student_id: edits["student_id"] ?? record["student_id"] ?? "" },
    state,
  );
  const values: Record<string, string> = { ...filled.record, ...edits };
  const row = planImport([values], state, { role, committees })[0]!;
  const kept = filled.kept.filter((k) => !edits[k.field]);
  const committeeName = (key: string) => {
    const found = committees.find(([id]) => id === key);
    return found ? found[ar ? 1 : 2] : key;
  };
  const superAdmin = isSuperAdmin(role);
  const fields: [string, [string, string]][] = [
    ["name_ar", ["الاسم بالعربية", "Arabic name"]],
    ["name_en", ["الاسم بالإنجليزية", "English name"]],
    ["student_id", ["الرقم الجامعي", "Student ID"]],
    ["email", ["البريد الإلكتروني", "Email"]],
    ["major", ["التخصص", "Major"]],
    ...(superAdmin ? [["whatsapp", ["واتساب", "WhatsApp"]] as [string, [string, string]]] : []),
  ];
  const set = (name: string, value: string) => setEdits((old) => ({ ...old, [name]: value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFailure("");
    let saved = false;
    try {
      if (row.status !== "same") {
        await importMembers([row.patch]);
        saved = true;
        await refreshMembers(queryClient);
      }
      if (response.status !== "accepted")
        await updateResponses([response.id], { status: "accepted" });
      onDone(
        row.status === "new"
          ? t([
              "أضيف العضو. هو مخفي من صفحة الفريق حتى تفعّل الإظهار.",
              "Member added. They stay off the team page until switched on.",
            ])
          : row.status === "update"
            ? t(["حُدّث العضو.", "Member updated."])
            : t(["هذا الشخص عضو بالفعل.", "Already a member."]),
      );
    } catch {
      await refreshMembers(queryClient);
      await queryClient.invalidateQueries({ queryKey: importStateKey });
      setFailure(
        saved
          ? t([
              "حُفظ العضو ولم تتغير حالة الرد. أعد المحاولة.",
              "The member was saved but the response status was not. Try again.",
            ])
          : t([
              "تعذر التأكد من الحفظ. تحقق من الصلاحية والاتصال ومن تبويب الأعضاء، ثم أعد المحاولة.",
              "The save could not be confirmed. Check access, connection and the Members tab, then try again.",
            ]),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3">
      <dl className="max-h-40 overflow-y-auto rounded-xl bg-muted p-3 text-sm">
        {form.questions.map((q) => (
          <div key={q.id}>
            <dt className="font-bold">{questionLabel(q, lang)}</dt>
            <dd dir="auto" className="whitespace-pre-wrap break-words">
              {answerText(response, q.id)}
            </dd>
          </div>
        ))}
      </dl>
      {fields.map(([name, label]) => (
        <label key={name} className="grid gap-1 text-sm font-bold">
          <span>{t(label)}</span>
          <Input
            value={values[name] ?? filled.stored[name] ?? ""}
            onChange={(e) => set(name, e.target.value)}
            dir="auto"
          />
        </label>
      ))}
      <Choice
        label={t(["اللجنة", "Committee"])}
        value={values["committee"] ?? filled.stored["committee"] ?? ""}
        onChange={(committee) => set("committee", committee)}
        options={committees.map(([key, arName, enName]) => [key, ar ? arName : enName])}
        ar={ar}
      />
      {unknownSkills.length > 0 && (
        <p className="text-sm">
          {t([
            "مهارات ليست في القائمة ولن تُنسخ: ",
            "Skills not on the list, will not be copied: ",
          ])}
          <bdi>{unknownSkills.join(ar ? "، " : ", ")}</bdi>
        </p>
      )}
      {kept.length > 0 && (
        <div role="status" className="rounded-xl bg-muted p-3 text-sm">
          <strong>
            {t([
              "تبقى القيم المحفوظة. لتغيير قيمة، اكتبها أو اخترها في حقلها.",
              "Stored values are kept. To change one, type or choose it in its field.",
            ])}
          </strong>
          <ul className="ms-4">
            {kept.map(({ field, stored, applied }) => {
              const shown = field === "committee" ? committeeName : (value: string) => value;
              return (
                <li key={field} className="break-words">
                  <code dir="ltr">{field}</code>: <bdi>{shown(stored)}</bdi> (
                  {t(["في الطلب: ", "application: "])}
                  <bdi>{shown(applied)}</bdi>)
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {row.status === "update" && (
        <div role="status" className="rounded-xl bg-secondary p-3 text-sm">
          <strong>{t(["سيُعدّل العضو الموجود:", "This changes the existing member:"])}</strong>
          <ImportChanges ar={ar} row={row} />
        </div>
      )}
      {(row.errors.length > 0 || failure) && (
        <ul role="alert" className="text-sm text-primary">
          {[...row.errors.map((e) => t(e)), ...(failure ? [failure] : [])].map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
      <BrandButton type="submit" disabled={busy || row.errors.length > 0}>
        {row.status === "new"
          ? t(["قبول وإضافة العضو", "Accept and add member"])
          : row.status === "update"
            ? t(["قبول وتحديث العضو", "Accept and update member"])
            : t(["قبول", "Accept"])}
      </BrandButton>
    </form>
  );
}
