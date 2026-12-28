import { useState, useEffect, type FormEvent } from "react";
import { supabase, watchQuery } from "@/lib/club/supabase";
import { validAccessReason } from "@/lib/club/admin-access";
import { BrandButton } from "../BrandButton";
import { Input } from "@/components/ui/input";

type Props = {
  ar: boolean;
};

type RequestRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  committee: string;
  position_title: string;
  reason: string;
  created_at: string;
};

const committees = [
  ["events", "الفعاليات", "Events"],
  ["media", "الإعلام", "Media"],
  ["communications", "العلاقات العامة والشراكات", "Public relations and partnerships"],
  ["general", "الإدارة العامة", "General administration"],
] as const;

const roles = [
  ["editor", "محرر عام", "General editor"],
  ["events_editor", "محرر الفعاليات", "Events editor"],
  ["media_editor", "محرر الإعلام", "Media editor"],
  ["communications_editor", "محرر العلاقات العامة والشراكات", "Communications editor"],
] as const;

const field = "w-full rounded-xl border border-border bg-background px-4 py-3 text-foreground";

export function AccessForm({ ar, email }: Props & { email: string }) {
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || requestId) return;

    const values = new FormData(event.currentTarget);
    const value = (key: string) => String(values.get(key) ?? "").trim();
    const reason = value("reason");
    if (!validAccessReason(reason)) {
      setMessage(
        ar
          ? "اكتب سببًا من 10 إلى 1000 حرف دون احتساب المسافات في البداية والنهاية."
          : "Enter 10 to 1000 characters for the reason, excluding leading and trailing spaces.",
      );
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const { data, error } = await supabase().rpc("submit_admin_request", {
        p_name: value("name"),
        p_phone: value("phone"),
        p_committee: value("committee"),
        p_position: value("position"),
        p_reason: reason,
      });

      if (error) {
        if (error.code === "23505") {
          setMessage(ar ? "لديك طلب قيد المراجعة بالفعل." : "You already have a pending request.");
          return;
        }

        if (error.code === "42501") {
          setMessage(
            ar
              ? "تأكد من توثيق بريدك الإلكتروني وصلاحية حسابك."
              : "Check your email verification and account eligibility.",
          );
          return;
        }

        if (error.code === "23514") {
          setMessage(
            ar
              ? "تحقق من رقم التواصل والاسم والمنصب، واكتب سببًا من 10 أحرف على الأقل بعد حذف المسافات الزائدة."
              : "Check the phone, name and position. Use at least 10 characters for the reason after trimming spaces.",
          );
          return;
        }
        if (error.code === "PGRST202" || error.code === "42883") {
          setMessage(
            ar
              ? "خدمة تقديم الطلبات غير متاحة حاليًا. تواصل مع إدارة النادي."
              : "Request submission is unavailable. Contact the club administrator.",
          );
          return;
        }
        throw error;
      }

      if (
        typeof data !== "string" ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(data)
      ) {
        setMessage(
          ar
            ? "لم يصل رقم الطلب. تأكد من حالة الطلب مع الإدارة قبل إعادة الإرسال."
            : "No request ID received. Check with the administrator before resubmitting.",
        );
        return;
      }
      setRequestId(data);
    } catch {
      setMessage(
        ar
          ? "تعذر إرسال الطلب. تحقق من البيانات وحاول مجددًا."
          : "Unable to submit. Check your details and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (requestId)
    return (
      <div
        role="status"
        className="mx-auto max-w-xl rounded-3xl border border-primary/30 bg-card p-8 text-center shadow-card"
      >
        <h2 className="text-2xl font-bold text-primary">
          {ar ? "تم إرسال طلبك" : "Request submitted"}
        </h2>
        <p className="mt-3 text-muted-foreground">
          {ar
            ? "طلبك الآن قيد المراجعة من مالك النادي."
            : "The club owner will review your request."}
        </p>
        <p className="mt-3 text-sm">
          {ar ? "رقم الطلب" : "Request ID"} <bdi dir="ltr">{requestId}</bdi>
        </p>
      </div>
    );

  return (
    <form
      onSubmit={submit}
      dir={ar ? "rtl" : "ltr"}
      className="mx-auto max-w-2xl space-y-5 rounded-3xl border border-border bg-card p-6 shadow-card md:p-8"
    >
      <div>
        <h2 className="text-2xl font-black">
          {ar ? "طلب صلاحية الإدارة" : "Request admin access"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {ar
            ? "أكمل بياناتك ليتمكن مالك النادي من مراجعة طلبك."
            : "Complete your details for the club owner to review."}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-2">
          <span>{ar ? "الاسم الكامل" : "Full name"}</span>
          <Input name="name" autoComplete="name" minLength={2} maxLength={150} required />
        </label>

        <label className="space-y-2">
          <span>{ar ? "البريد الإلكتروني" : "Email"}</span>
          <Input value={email} dir="ltr" readOnly />
        </label>

        <label className="space-y-2">
          <span>{ar ? "رقم التواصل" : "Phone number"}</span>
          <Input
            type="tel"
            dir="ltr"
            name="phone"
            autoComplete="tel"
            minLength={7}
            maxLength={25}
            required
          />
        </label>

        <label className="space-y-2">
          <span>{ar ? "اللجنة" : "Committee"}</span>
          <select name="committee" className={field} defaultValue="" required>
            <option value="" disabled>
              {ar ? "اختر اللجنة" : "Select committee"}
            </option>
            {committees.map(([id, arabic, english]) => (
              <option key={id} value={id}>
                {ar ? arabic : english}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block space-y-2">
        <span>{ar ? "المنصب" : "Position"}</span>
        <Input name="position" minLength={2} maxLength={100} required />
      </label>

      <label className="block space-y-2">
        <span>{ar ? "سبب طلب الصلاحية" : "Reason for requesting access"}</span>
        <textarea
          name="reason"
          aria-describedby="access-reason-hint"
          className={field}
          rows={4}
          maxLength={1000}
          required
        />
        <span id="access-reason-hint" className="block text-sm text-muted-foreground">
          {ar
            ? "10 أحرف على الأقل، دون احتساب المسافات في البداية والنهاية."
            : "At least 10 characters, excluding leading and trailing spaces."}
        </span>
      </label>

      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}

      <BrandButton type="submit" disabled={busy} className="w-full">
        {busy ? (ar ? "جارٍ الإرسال…" : "Submitting…") : ar ? "إرسال الطلب" : "Submit request"}
      </BrandButton>
    </form>
  );
}

async function loadRequests(): Promise<RequestRow[]> {
  const { data, error } = await supabase()
    .from("club_admin_requests")
    .select("id,full_name,email,phone,committee,position_title,reason,created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error) throw error;

  return (data ?? []) as RequestRow[];
}

export function OwnerRequests({ ar }: Props) {
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(
    () =>
      watchQuery(
        loadRequests,
        (rows) => {
          setRequests(rows);
          setFailed(false);
          setLoading(false);
        },
        () => {
          setRequests([]);
          setFailed(true);
          setLoading(false);
        },
        30000,
      ),
    [],
  );

  async function review(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (busy) return;

    const button = (event.nativeEvent as SubmitEvent).submitter;
    const decision = button?.getAttribute("value");

    if (decision !== "approved" && decision !== "rejected") return;

    const values = new FormData(event.currentTarget);
    const role = String(values.get("role") ?? "");
    const note = String(values.get("note") ?? "").trim();

    if (decision === "approved" && !role) {
      setNotice(ar ? "اختر نوع الصلاحية أولًا." : "Select a role first.");
      return;
    }

    if (
      !window.confirm(
        decision === "approved"
          ? ar
            ? "تأكيد الموافقة ومنح الصلاحية؟"
            : "Approve and grant access?"
          : ar
            ? "تأكيد رفض الطلب؟"
            : "Reject this request?",
      )
    )
      return;

    setBusy(id);
    setNotice("");

    try {
      const { error } = await supabase().rpc("review_admin_request", {
        p_id: id,
        p_decision: decision,
        p_role: decision === "approved" ? role : null,
        p_note: decision === "rejected" ? note || null : null,
      });

      if (error) throw error;

      setRequests((previous) => previous.filter((row) => row.id !== id));

      setNotice(
        decision === "approved"
          ? ar
            ? "تمت الموافقة ومنح الصلاحية."
            : "Access granted."
          : ar
            ? "تم رفض الطلب."
            : "Request rejected.",
      );

      window.dispatchEvent(new Event("club-data-changed"));
    } catch {
      setNotice(
        ar
          ? "تعذر تنفيذ القرار. تحقق من حالة الطلب وصلاحياتك."
          : "Unable to review. Check the request status and your permissions.",
      );
      window.dispatchEvent(new Event("club-data-changed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section
      dir={ar ? "rtl" : "ltr"}
      className="space-y-5 rounded-3xl border border-border bg-card p-5 shadow-card md:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-black">
          {ar ? "طلبات صلاحيات الإدارة" : "Admin access requests"}
        </h2>

        {!loading && !failed && (
          <span className="rounded-full bg-primary/10 px-4 py-2 text-sm font-bold text-primary">
            {requests.length} {ar ? "قيد المراجعة" : "pending"}
          </span>
        )}
      </div>

      {notice && <p role="status">{notice}</p>}

      {loading ? (
        <p>{ar ? "جارٍ التحميل…" : "Loading…"}</p>
      ) : failed ? (
        <p role="alert">{ar ? "تعذر تحميل الطلبات." : "Unable to load requests."}</p>
      ) : requests.length === 0 ? (
        <p className="rounded-2xl bg-muted p-6 text-center text-muted-foreground">
          {ar ? "لا توجد طلبات معلقة حاليًا." : "No pending requests."}
        </p>
      ) : (
        requests.map((request) => {
          const committee = committees.find(([id]) => id === request.committee);

          return (
            <article key={request.id} className="space-y-4 rounded-2xl border border-border p-5">
              <div>
                <h3 className="text-lg font-bold">{request.full_name}</h3>
                <p dir="ltr" className="break-all text-sm">
                  {request.email}
                </p>
                <p dir="ltr" className="text-sm">
                  {request.phone}
                </p>
              </div>

              <div className="flex flex-wrap gap-3 text-sm">
                <span className="rounded-full bg-primary/10 px-3 py-1 text-primary">
                  {committee ? committee[ar ? 1 : 2] : request.committee}
                </span>
                <span>{request.position_title}</span>
                <time dateTime={request.created_at}>
                  {new Date(request.created_at).toLocaleDateString(ar ? "ar" : "en")}
                </time>
              </div>

              <p className="whitespace-pre-wrap break-words rounded-xl bg-muted p-4">
                {request.reason}
              </p>

              <form className="space-y-4" onSubmit={(event) => void review(event, request.id)}>
                <label className="block space-y-2">
                  <span>{ar ? "نوع الصلاحية" : "Account role"}</span>
                  <select className={field} name="role" defaultValue="">
                    <option value="">{ar ? "اختر الصلاحية" : "Select role"}</option>
                    {roles.map(([id, arabic, english]) => (
                      <option value={id} key={id}>
                        {ar ? arabic : english}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-2">
                  <span>{ar ? "سبب الرفض (اختياري)" : "Rejection reason (optional)"}</span>
                  <textarea name="note" rows={2} maxLength={500} className={field} />
                </label>

                <div className="flex flex-wrap gap-3">
                  <BrandButton type="submit" value="approved" disabled={busy !== null}>
                    {ar ? "موافقة ومنح الصلاحية" : "Approve access"}
                  </BrandButton>

                  <BrandButton
                    type="submit"
                    value="rejected"
                    variant="outline"
                    className="text-destructive"
                    disabled={busy !== null}
                  >
                    {ar ? "رفض الطلب" : "Reject request"}
                  </BrandButton>
                </div>
              </form>
            </article>
          );
        })
      )}
    </section>
  );
}
