type Config = { url: string; secret: string };
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const reply = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { ...cors, "Cache-Control": "no-store" } });
const maxBody = 32768;
const statusOf: Record<string, number> = {
  form_invalid: 400,
  form_rejected: 400,
  form_not_found: 404,
  form_closed: 409,
  form_full: 409,
  form_duplicate: 409,
  form_rate_limited: 429,
};

/**
 * A visitor's form submission. club_form_attempt counts every attempt against the rate limit;
 * club_submit_form checks the honeypot and the answers. This only adds the visitor's IP, which a
 * browser must not be trusted to send.
 */
export async function handleSubmitForm(req: Request, config: Config, http: typeof fetch = fetch) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" });
  if (Number(req.headers.get("content-length")) > maxBody)
    return reply(413, { error: "too_large" });
  try {
    const text = await req.text();
    if (text.length > maxBody) return reply(413, { error: "too_large" });
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return reply(400, { error: "bad_request" });
    }
    const { slug, answers, website } = body ?? {};
    if (
      typeof slug !== "string" ||
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ||
      !answers ||
      typeof answers !== "object" ||
      Array.isArray(answers)
    )
      return reply(400, { error: "bad_request" });
    if (!config.secret) return reply(503, { error: "not_configured" });
    // Cloudflare sits in front of Supabase and sets this; same source as the feedback RPC.
    const ip =
      req.headers.get("cf-connecting-ip") ||
      (req.headers.get("x-forwarded-for") || "").split(",")[0]!.trim();
    const rpc = (name: string, args: Record<string, unknown>) =>
      http(`${config.url}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: {
          apikey: config.secret,
          authorization: `Bearer ${config.secret}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(args),
      });
    // Its own call, so the attempt stays counted when the submission below is refused.
    let response = await rpc("club_form_attempt", { form_slug: slug, ip });
    if (response.ok)
      response = await rpc("club_submit_form", {
        form_slug: slug,
        answers,
        website: typeof website === "string" ? website : "",
        ip,
      });
    const result = await response.json().catch(() => null);
    if (response.ok) return reply(200, { message: typeof result === "string" ? result : null });
    const code = typeof result?.message === "string" ? result.message : "";
    if (!(code in statusOf)) return reply(502, { error: "failed" });
    return reply(
      statusOf[code]!,
      code === "form_invalid" ? { error: code, question: result.details } : { error: code },
    );
  } catch {
    return reply(502, { error: "failed" });
  }
}
if (typeof Deno !== "undefined")
  Deno.serve((req) =>
    handleSubmitForm(req, {
      url: Deno.env.get("SUPABASE_URL") || "",
      secret: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
    }),
  );
