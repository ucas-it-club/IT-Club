import { ApplicantSignup } from "./admin/ApplicantSignup";
import { AccessForm } from "./admin/AccessRequests";
import { adminSections } from "@/lib/club/admin-sections";
import { NewsWorkspace } from "./admin/NewsWorkspace";
import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useClub } from "./club-context";
import {
  configured,
  observeAuth,
  signIn,
  signOut,
  loadRole,
  watchQuery,
} from "@/lib/club/supabase";
import { BrandButton } from "@/components/club/BrandButton";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "./PasswordInput";
import { AdminWorkspace } from "./admin/AdminWorkspace";

export function AdminPanel() {
  const queryClient = useQueryClient();
  const { lang, setupRequired } = useClub();
  const ar = lang === "ar";
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState("");
  const [checking, setChecking] = useState(configured);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [registering, setRegistering] = useState(false);
  useEffect(() => {
    if (!configured) return;
    let stopRole = () => {};
    let currentUserId: string | null | undefined;

    const stopAuth = observeAuth((current) => {
      if (currentUserId === (current?.id ?? null)) return;
      currentUserId = current?.id ?? null;
      queryClient.removeQueries({ queryKey: ["club-media"] });
      stopRole();
      setUser(current);
      setRole("");

      if (!current) {
        setChecking(false);

        return;
      }

      setRegistering(false);
      setChecking(true);
      stopRole = watchQuery(
        () => loadRole(current.id),
        (value) => {
          setRole(value);
          setChecking(false);
        },
        () => {
          setRole("");
          setChecking(false);
        },
        30000,
      );
    });

    return () => {
      stopAuth();
      stopRole();
    };
  }, [queryClient]);

  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const values = new FormData(e.currentTarget);

    try {
      await signIn(String(values.get("email")), String(values.get("password")));
    } catch {
      setError(
        ar
          ? "تعذر تسجيل الدخول. تحقق من بياناتك وحاول مجددًا."
          : "Sign-in failed. Check your details and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (setupRequired)
    return (
      <div className="rounded-3xl border border-border bg-card p-8">
        <h1 className="text-2xl font-black">
          {ar ? "تفعيل قاعدة بيانات النادي" : "Set up the club database"}
        </h1>
        <p className="mt-4">
          {ar
            ? "اتصال Supabase جاهز. شغّلي ملف إعداد قاعدة البيانات في SQL Editor، ثم أنشئي حساب المدير وفعّلي صلاحيته."
            : "Supabase is connected. Run the database setup SQL, then create and authorize the administrator account."}
        </p>
      </div>
    );

  if (!configured)
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-border bg-card p-8">
        <h1 className="text-3xl font-black">{ar ? "لوحة الإدارة" : "Administration"}</h1>
        <p className="mt-4 text-muted-foreground">
          {ar
            ? "لوحة الإدارة غير متاحة حتى إتمام إعداد الخدمة."
            : "Administration is unavailable until service setup is complete."}
        </p>
      </div>
    );

  if (checking) return <p role="status">{ar ? "جارٍ التحقق من الصلاحيات…" : "Checking access…"}</p>;

  if (!user && registering) return <ApplicantSignup ar={ar} onBack={() => setRegistering(false)} />;

  if (!user)
    return (
      <form
        onSubmit={login}
        className="club-login mx-auto max-w-md space-y-5 rounded-3xl border border-border bg-card p-8 shadow-card"
      >
        <h1 className="text-3xl font-black">{ar ? "تسجيل دخول الإدارة" : "Admin sign-in"}</h1>
        <p className="club-login-description">
          {ar
            ? "مساحة فريق النادي لإدارة المحتوى والفعاليات. سجّل الدخول بحسابك المصرّح."
            : "Your team workspace for content and events. Sign in with your authorized account."}
        </p>
        <label className="block">
          <span className="mb-2 block">{ar ? "البريد الإلكتروني" : "Email"}</span>
          <Input name="email" type="email" autoComplete="username" dir="ltr" required />
        </label>
        <div className="block">
          <label htmlFor="login-password" className="mb-2 block">
            {ar ? "كلمة المرور" : "Password"}
          </label>
          <PasswordInput
            ar={ar}
            id="login-password"
            name="password"
            autoComplete="current-password"
            required
          />
        </div>
        {error && <p role="alert">{error}</p>}
        <BrandButton disabled={busy} type="submit">
          {busy ? (ar ? "جارٍ الدخول…" : "Signing in…") : ar ? "دخول" : "Sign in"}
        </BrandButton>
        <div className="border-t border-border pt-4">
          <BrandButton
            type="button"
            variant="outline"
            className="w-full"
            disabled={busy}
            onClick={() => {
              setError("");
              setRegistering(true);
            }}
          >
            {ar ? "إنشاء حساب جديد" : "Create account"}
          </BrandButton>
        </div>
      </form>
    );

  const sections = adminSections(role);
  if (!sections)
    return (
      <div>
        <p role="alert">
          {ar
            ? "هذا الحساب غير مخوّل بإدارة الموقع."
            : "This account does not have administrative access."}
        </p>
        {user.email && user.email_confirmed_at && (
          <AccessForm key={user.id} ar={ar} email={user.email} />
        )}
        <BrandButton className="mt-5" onClick={() => void signOut()}>
          {ar ? "تسجيل الخروج" : "Sign out"}
        </BrandButton>
      </div>
    );

  if (sections.standalone) return <NewsWorkspace key={user.id} standalone />;
  return <AdminWorkspace key={user.id + role} role={role} user={user} sections={sections} />;
}
