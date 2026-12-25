import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/club/supabase";
import { loginEmail } from "@/lib/club/admin-access";
import { BrandButton } from "../BrandButton";
import { PasswordInput } from "../PasswordInput";
import { Input } from "@/components/ui/input";

type Props = {
  ar: boolean;
  onBack: () => void;
};

export function ApplicantSignup({ ar, onBack }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [resent, setResent] = useState(false);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) return;

    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirm") ?? "");

    setError("");

    if (password.length < 14 || password.length > 128) {
      setError(
        ar
          ? "يجب أن تتكون كلمة المرور من 14 إلى 128 حرفًا."
          : "Password must contain 14 to 128 characters.",
      );
      return;
    }

    if (password !== confirm) {
      setError(ar ? "كلمتا المرور غير متطابقتين." : "Passwords do not match.");
      return;
    }

    setBusy(true);

    try {
      const address = loginEmail(String(form.get("email") ?? ""));

      const { data, error: signupError } = await supabase().auth.signUp({
        email: address,
        password,
        options: {
          emailRedirectTo: window.location.origin + window.location.pathname,
        },
      });

      if (signupError) {
        if (signupError.status === 429) {
          setError(
            ar
              ? "طلبات كثيرة. انتظر قليلًا ثم حاول مجددًا."
              : "Too many requests. Please try again later.",
          );
          return;
        }

        if (signupError.code === "weak_password") {
          setError(ar ? "اختر كلمة مرور أقوى." : "Please choose a stronger password.");
          return;
        }

        if (signupError.code === "signup_disabled") {
          setError(
            ar ? "إنشاء الحسابات غير متاح حاليًا." : "Registration is currently unavailable.",
          );
          return;
        }

        if (signupError.code !== "user_already_exists") throw signupError;
      }

      if (data.session) {
        onBack();
        return;
      }

      setEmail(address);
    } catch {
      setError(
        ar
          ? "تعذر إكمال التسجيل. تحقق من البريد أو حاول تسجيل الدخول."
          : "Unable to complete registration. Check your email or try signing in.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (busy || !email) return;

    setBusy(true);
    setError("");
    setResent(false);

    try {
      const { error: resendError } = await supabase().auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: window.location.origin + window.location.pathname,
        },
      });

      if (resendError) throw resendError;

      setResent(true);
    } catch {
      setError(
        ar
          ? "تعذر إعادة الإرسال. انتظر قليلًا ثم حاول مجددًا."
          : "Unable to resend. Please wait and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (email)
    return (
      <section
        dir={ar ? "rtl" : "ltr"}
        className="club-login mx-auto max-w-md space-y-5 rounded-3xl border border-border bg-card p-8 text-center shadow-card"
      >
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-primary/10 text-3xl text-primary">
          <span aria-hidden="true">✉</span>
        </div>

        <h1 className="text-2xl font-black">
          {ar ? "تحقق من بريدك الإلكتروني" : "Check your email"}
        </h1>

        <p className="text-muted-foreground">
          {ar
            ? "إذا كان البريد مؤهلًا للتسجيل، ستصلك رسالة تحتوي على رابط التأكيد."
            : "If this email is eligible for registration, you will receive a confirmation link."}
        </p>

        <p dir="ltr" className="break-all rounded-xl bg-muted p-3 font-semibold">
          {email}
        </p>

        <p className="text-sm text-muted-foreground">
          {ar
            ? "بعد تأكيد البريد، سجّل الدخول لتقديم طلب صلاحية الإدارة. إذا كان لديك حساب بالفعل، يمكنك تسجيل الدخول مباشرة."
            : "After verification, sign in to request admin access. Existing users can sign in directly."}
        </p>

        {resent && (
          <p role="status" className="text-primary">
            {ar ? "تم إرسال طلب تأكيد جديد." : "A new confirmation was requested."}
          </p>
        )}

        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}

        <BrandButton type="button" className="w-full" onClick={onBack} disabled={busy}>
          {ar ? "العودة لتسجيل الدخول" : "Back to sign in"}
        </BrandButton>

        <BrandButton
          type="button"
          variant="outline"
          className="w-full"
          disabled={busy}
          onClick={() => void resend()}
        >
          {busy
            ? ar
              ? "جارٍ الإرسال…"
              : "Sending…"
            : ar
              ? "إعادة إرسال رابط التأكيد"
              : "Resend confirmation"}
        </BrandButton>
      </section>
    );

  return (
    <form
      onSubmit={register}
      dir={ar ? "rtl" : "ltr"}
      className="club-login mx-auto max-w-md space-y-5 rounded-3xl border border-border bg-card p-8 shadow-card"
    >
      <div>
        <h1 className="text-3xl font-black">{ar ? "إنشاء حساب جديد" : "Create account"}</h1>

        <p className="mt-3 text-sm text-muted-foreground">
          {ar
            ? "أنشئ حسابك لتقديم طلب الانضمام إلى فريق إدارة النادي."
            : "Create an account to request access to the club administration team."}
        </p>
      </div>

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

      <div>
        <label htmlFor="signup-password" className="mb-2 block">
          {ar ? "كلمة المرور" : "Password"}
        </label>

        <PasswordInput
          ar={ar}
          id="signup-password"
          name="password"
          autoComplete="new-password"
          minLength={14}
          maxLength={128}
          required
        />

        <p className="mt-2 text-xs text-muted-foreground">
          {ar ? "استخدم 14 حرفًا على الأقل." : "Use at least 14 characters."}
        </p>
      </div>

      <div>
        <label htmlFor="signup-confirm" className="mb-2 block">
          {ar ? "تأكيد كلمة المرور" : "Confirm password"}
        </label>

        <PasswordInput
          ar={ar}
          id="signup-confirm"
          name="confirm"
          autoComplete="new-password"
          minLength={14}
          maxLength={128}
          required
        />
      </div>

      <div className="rounded-xl bg-primary/5 p-4 text-sm text-muted-foreground">
        {ar
          ? "إنشاء الحساب لا يمنحك صلاحيات الإدارة. يجب أن يوافق مالك النادي على طلبك."
          : "Registration does not grant admin access. The club owner must approve your request."}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <BrandButton type="submit" className="w-full" disabled={busy}>
        {busy
          ? ar
            ? "جارٍ إنشاء الحساب…"
            : "Creating account…"
          : ar
            ? "إنشاء الحساب"
            : "Create account"}
      </BrandButton>

      <BrandButton
        variant="ghost"
        type="button"
        className="w-full"
        disabled={busy}
        onClick={onBack}
      >
        {ar ? "لديك حساب؟ سجّل الدخول" : "Already registered? Sign in"}
      </BrandButton>
    </form>
  );
}
