import { useRef, useState, type FormEvent } from "react";
import { createSignupFlow } from "@/lib/club/applicant-signup";
import { supabase } from "@/lib/club/supabase";
import { BrandButton } from "../BrandButton";
import { PasswordInput } from "../PasswordInput";
import { Input } from "@/components/ui/input";

type Props = { ar: boolean; onBack: () => void };
type Step = "email" | "code" | "password" | "done";

export function ApplicantSignup({ ar, onBack }: Props) {
  const flow = useRef<ReturnType<typeof createSignupFlow> | null>(null);
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resent, setResent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || step === "done") return;
    const form = new FormData(event.currentTarget);
    const resend = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name") === "resend";
    setBusy(true);
    setError("");
    setResent(false);
    try {
      const signup = (flow.current ??= createSignupFlow(supabase().auth));
      if (step === "email" || resend) {
        setEmail(await signup.send(resend ? email : String(form.get("email"))));
        setStep("code");
        setResent(resend);
      } else if (step === "code") {
        await signup.verify(String(form.get("code")).trim());
        setStep("password");
      } else {
        const password = String(form.get("password") ?? "");
        const confirm = String(form.get("confirm") ?? "");
        if (password !== confirm) {
          setError(ar ? "كلمتا المرور غير متطابقتين." : "Passwords do not match.");
          return;
        }
        const signedIn = await signup.save(password, confirm);
        flow.current = null;
        if (!signedIn) setStep("done");
      }
    } catch (err) {
      if (err && typeof err === "object" && "status" in err && err.status === 429)
        setError(ar ? "انتظر قليلًا قبل المحاولة مجددًا." : "Please wait before trying again.");
      else if (step === "email" || resend)
        setError(
          ar
            ? "تعذر إرسال الرمز. تحقق من البريد وحاول مجددًا."
            : "Could not send a code. Check your email and retry.",
        );
      else if (step === "code")
        setError(
          ar
            ? "تعذر التحقق. راجع الرمز أو اطلب رمزًا جديدًا."
            : "Check the code or request a new one.",
        );
      else
        setError(
          ar
            ? "تعذر الحفظ. جرّب كلمة مرور أقوى أو أعد التحقق من بريدك."
            : "Could not save. Try a stronger password or verify your email again.",
        );
    } finally {
      setBusy(false);
    }
  }

  const titles = {
    email: ar ? "إنشاء حساب" : "Create account",
    code: ar ? "تأكيد البريد الإلكتروني" : "Verify your email",
    password: ar ? "تعيين كلمة المرور" : "Set password",
    done: ar ? "تم حفظ كلمة المرور" : "Password saved",
  };

  return (
    <form
      onSubmit={submit}
      dir={ar ? "rtl" : "ltr"}
      className="club-login mx-auto max-w-md space-y-5 rounded-3xl border border-border bg-card p-8 shadow-card"
    >
      <h1 aria-live="polite" className="text-3xl font-black">
        {titles[step]}
      </h1>
      {step === "email" && (
        <label className="block">
          <span className="mb-2 block">{ar ? "البريد الإلكتروني" : "Email"}</span>
          <Input
            name="email"
            type="email"
            autoComplete="email"
            dir="ltr"
            maxLength={254}
            placeholder="name@example.com"
            required
          />
        </label>
      )}
      {step === "code" && (
        <>
          <p>
            {ar ? "أدخل الرمز المرسل إلى" : "Enter the code sent to"} <bdi dir="ltr">{email}</bdi>
          </p>
          <label className="block">
            <span className="mb-2 block">
              {ar ? "رمز التحقق كاملًا" : "Full verification code"}
            </span>
            <Input
              name="code"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,10}"
              required
            />
          </label>
          {resent && <p role="status">{ar ? "تم طلب رمز جديد." : "New code requested."}</p>}
        </>
      )}
      {step === "password" && (
        <>
          <p>
            {ar
              ? "استخدم من 14 إلى 128 حرفًا. إذا كان لديك حساب، فستُستبدل كلمة مروره."
              : "Use 14 to 128 characters. This replaces the password if you already have an account."}
          </p>
          {(["password", "confirm"] as const).map((name) => (
            <div key={name}>
              <label htmlFor={"signup-" + name} className="mb-2 block">
                {name === "password"
                  ? ar
                    ? "كلمة المرور"
                    : "Password"
                  : ar
                    ? "تأكيد كلمة المرور"
                    : "Confirm password"}
              </label>
              <PasswordInput
                ar={ar}
                id={"signup-" + name}
                name={name}
                autoComplete="new-password"
                minLength={14}
                maxLength={128}
                required
              />
            </div>
          ))}
        </>
      )}
      {step === "done" && (
        <p role="status">
          {ar
            ? "تعذّر الدخول التلقائي. سجّل الدخول بكلمة المرور الجديدة لمتابعة طلبك."
            : "Automatic sign-in failed. Sign in with your new password to continue."}
        </p>
      )}
      <p className="rounded-xl bg-primary/5 p-4 text-sm text-muted-foreground">
        {ar
          ? "يتطلب الوصول إلى لوحة الإدارة موافقة مالك النادي."
          : "Registration does not grant admin access. The club owner must approve your request."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {step !== "done" && (
        <BrandButton type="submit" className="w-full" disabled={busy}>
          {busy
            ? ar
              ? "يرجى الانتظار…"
              : "Please wait…"
            : step === "email"
              ? ar
                ? "إرسال رمز التحقق"
                : "Send code"
              : step === "code"
                ? ar
                  ? "تأكيد الرمز"
                  : "Verify code"
                : ar
                  ? "حفظ كلمة المرور"
                  : "Save password"}
        </BrandButton>
      )}
      {step === "code" && (
        <BrandButton
          name="resend"
          formNoValidate
          type="submit"
          variant="outline"
          className="w-full"
          disabled={busy}
        >
          {ar ? "إعادة إرسال الرمز" : "Resend code"}
        </BrandButton>
      )}
      {(step === "code" || step === "password") && (
        <BrandButton
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            flow.current = null;
            setError("");
            setResent(false);
            setStep("email");
          }}
        >
          {ar ? "البدء من جديد" : "Start over"}
        </BrandButton>
      )}
      <BrandButton
        variant="ghost"
        type="button"
        className="w-full"
        disabled={busy}
        onClick={onBack}
      >
        {ar ? "العودة لتسجيل الدخول" : "Back to sign in"}
      </BrandButton>
    </form>
  );
}
