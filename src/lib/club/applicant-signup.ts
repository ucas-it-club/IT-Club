import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loginEmail } from "./admin-access";
import { url, key } from "./public-api";

type Auth = Pick<
  SupabaseClient["auth"],
  "signInWithOtp" | "verifyOtp" | "updateUser" | "getSession"
>;
type AppAuth = Pick<SupabaseClient["auth"], "setSession">;

export function signupFlow(auth: Auth, appAuth: AppAuth) {
  let email = "";
  let verified = false;

  async function send(address: string) {
    verified = false;
    const target = loginEmail(address);
    const { error } = await auth.signInWithOtp({
      email: target,
      options: { shouldCreateUser: true },
    });
    if (error) throw error;
    email = target;
    return email;
  }

  async function verify(token: string) {
    verified = false;
    if (!email || !/^[0-9]{6,10}$/.test(token)) throw new Error("Invalid code");
    const { data, error } = await auth.verifyOtp({ email, token, type: "email" });
    if (error) throw error;
    const user = data.session?.user;
    if (!user?.email_confirmed_at || user.email?.toLowerCase() !== email)
      throw new Error("Unverified email");
    verified = true;
  }

  async function save(password: string, confirm: string) {
    if (!verified || password.length < 14 || password.length > 128 || password !== confirm)
      throw new Error("Invalid registration");
    const { data, error } = await auth.updateUser({ password });
    if (error) throw error;
    verified = false;
    try {
      const { data: current, error: sessionError } = await auth.getSession();
      const session = current.session;
      if (
        sessionError ||
        !session?.user.email_confirmed_at ||
        session.user.email?.toLowerCase() !== email ||
        session.user.id !== data.user?.id
      )
        return false;
      const result = await appAuth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      return !result.error && result.data.session?.user.id === session.user.id;
    } catch {
      return false;
    }
  }

  return { send, verify, save };
}

export function createSignupFlow(appAuth: AppAuth) {
  const client = createClient(url, key, {
    auth: {
      storageKey: "club-applicant-" + crypto.randomUUID(),
      persistSession: false,
      detectSessionInUrl: false,
      autoRefreshToken: false,
    },
  });
  return signupFlow(client.auth, appAuth);
}
