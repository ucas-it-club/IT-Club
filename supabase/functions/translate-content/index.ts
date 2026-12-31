type Config = { url: string; key: string; deepl: string };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Cache-Control": "no-store",
};

const permissions = new Map([
  ["news", ["super_admin", "media_editor", "communications_editor"]],
  ["events", ["super_admin", "editor", "events_editor"]],
  ["members", ["super_admin", "editor", "communications_editor", "events_editor"]],
  ["partners", ["super_admin", "editor", "partnerships_editor", "communications_editor"]],
]);

function reply(status: number, error: string) {
  return Response.json({ error }, { status, headers: cors });
}

export async function handleTranslation(req: Request, config: Config, http: typeof fetch = fetch) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, "method");
  const authorization = req.headers.get("authorization");
  if (!authorization || !/^Bearer \S+$/i.test(authorization)) return reply(401, "session");
  if (!config.url || !config.key || !config.deepl) return reply(503, "unavailable");
  if (Number(req.headers.get("content-length")) > 131072) return reply(413, "size");
  const body = await req.json().catch(() => null);
  const allowed = permissions.get(body?.kind);
  const text = body?.text;
  if (
    !allowed ||
    !Array.isArray(text) ||
    !text.length ||
    text.length > 50 ||
    text.some((value) => typeof value !== "string" || !value.trim()) ||
    text.join("").length > 24000
  )
    return reply(400, "invalid");

  const headers = { authorization, apikey: config.key };
  const signal = AbortSignal.timeout(20000);
  try {
    const auth = await http(config.url + "/auth/v1/user", { headers, signal });
    if (!auth.ok) return reply(401, "session");
    const user = await auth.json();
    if (typeof user?.id !== "string" || !user.id) return reply(401, "session");
    const query = new URLSearchParams({ select: "role", id: "eq." + user.id });
    const profile = await http(config.url + "/rest/v1/club_admins?" + query, { headers, signal });
    if (!profile.ok) return reply(403, "forbidden");
    const rows = await profile.json();
    if (!Array.isArray(rows) || rows.length !== 1 || !allowed.includes(rows[0]?.role))
      return reply(403, "forbidden");

    const translated = await http("https://api-free.deepl.com/v2/translate", {
      method: "POST",
      headers: {
        Authorization: "DeepL-Auth-Key " + config.deepl,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text, source_lang: "AR", target_lang: "EN-US" }),
      signal,
    });
    if (translated.status === 456) return reply(429, "quota");
    if (translated.status === 429) return reply(429, "busy");
    if (!translated.ok) return reply(502, "provider");
    const data = await translated.json();
    const result: unknown = data?.translations;
    if (
      !Array.isArray(result) ||
      result.length !== text.length ||
      result.some((entry) => typeof entry?.text !== "string" || !entry.text.trim())
    )
      return reply(502, "provider");
    return Response.json({ translations: result.map((entry) => entry.text) }, { headers: cors });
  } catch {
    return reply(502, "unavailable");
  }
}

if (typeof Deno !== "undefined") {
  Deno.serve((req) =>
    handleTranslation(req, {
      url: Deno.env.get("SUPABASE_URL") ?? "",
      key:
        JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}")?.default ||
        Deno.env.get("SUPABASE_ANON_KEY") ||
        "",
      deepl: Deno.env.get("DEEPL_API_KEY") ?? "",
    }),
  );
}
