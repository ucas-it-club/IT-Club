import { PGlite } from "@electric-sql/pglite";
import { applyMigration } from "./helpers/migrations.mjs";
import { actAs, asService, fakeSupabase } from "./helpers/supabase-fake.mjs";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { handleTranslation } from "../supabase/functions/translate-content/index.ts";
import { close, load } from "./helpers/render.mjs";

after(close);
const config = {
  url: "https://example.supabase.co",
  key: "public-key",
  account: "club",
  token: "test-only",
  secret: "server-key",
};
const id = "11111111-0000-4000-8000-111111111111";
function request(text = ["نادي التقنية"], kind = "news", authorization = "Bearer session") {
  return new Request("https://example.org", {
    method: "POST",
    headers: { authorization },
    body: JSON.stringify({ kind, text }),
  });
}

const totals = { day: { requests: 1, characters: 12 }, month: { requests: 3, characters: 40 } };
function backend(roles, result, calls = [], expected = { t0: "نادي التقنية" }) {
  return async (url, init) => {
    calls.push(url);
    if (url.endsWith("/rpc/club_translation_usage")) {
      assert.equal(init.headers.apikey, config.secret);
      assert.equal(init.headers.authorization, "Bearer server-key");
      return Response.json(totals);
    }
    if (url.startsWith(config.url)) {
      assert.equal(init.headers.authorization, "Bearer session");
      assert.equal(init.headers.apikey, config.key);
      if (url.endsWith("/auth/v1/user")) return Response.json({ id });
      assert.equal(new URL(url).searchParams.get("id"), "eq." + id);
      return Response.json(roles);
    }
    assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/club/ai/v1/chat/completions");
    assert.equal(init.headers.Authorization, "Bearer test-only");
    const payload = JSON.parse(init.body);
    assert.equal(payload.model, "@cf/zai-org/glm-4.7-flash");
    assert.match(payload.messages[0].content, /University College of Applied Sciences \(UCAS\)/);
    assert.match(payload.messages[0].content, /IT Club/);
    assert.deepEqual(JSON.parse(payload.messages[1].content), expected);
    assert.equal(payload.response_format.type, "json_object");
    return result;
  };
}

function answer(fields, finish_reason = "stop") {
  return Response.json({
    choices: [{ finish_reason, message: { content: JSON.stringify(fields) } }],
  });
}

test("GLM translates unique segments with a server-only credential and counts them once", async () => {
  const calls = [];
  const mock = backend([{ role: "media_editor" }], answer({ t0: "IT Club" }), calls);
  const http = async (url, init) => {
    if (url.endsWith("/rpc/club_translation_usage"))
      assert.deepEqual(JSON.parse(init.body), {
        source_characters: Array.from("نادي التقنية").length,
      });
    return mock(url, init);
  };
  const response = await handleTranslation(request(["نادي التقنية", "نادي التقنية"]), config, http);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { translations: ["IT Club", "IT Club"], usage: totals });
  assert.equal(calls.length, 4);
});

test("viewing the meter requires permission and never contacts the model", async () => {
  for (const role of ["media_editor", "events_editor"]) {
    const req = new Request("https://example.org", {
      method: "POST",
      headers: { authorization: "Bearer session" },
      body: JSON.stringify({ kind: "news", action: "usage" }),
    });
    const calls = [];
    const mock = backend([{ role }], null, calls);
    const res = await handleTranslation(req, config, async (url, init) => {
      if (url.endsWith("/rpc/club_translation_usage"))
        assert.deepEqual(JSON.parse(init.body), { source_characters: 0 });
      return mock(url, init);
    });
    assert.equal(res.status, role === "media_editor" ? 200 : 403);
    if (res.ok) assert.deepEqual(await res.json(), { usage: totals });
    assert.ok(calls.every((url) => url.startsWith(config.url)));
  }
});

test("invalid sessions, missing roles and wrong committees cannot use the translation key", async () => {
  const calls = [];
  assert.equal(
    (await handleTranslation(request(["x"], "news", ""), config, backend([], null, calls))).status,
    401,
  );
  assert.equal(calls.length, 0);
  assert.equal(
    (await handleTranslation(request(), config, async () => new Response(null, { status: 401 })))
      .status,
    401,
  );
  for (const roles of [
    [],
    [{ role: "applicant" }],
    [{ role: "events_editor" }],
    [{ role: "editor" }],
  ]) {
    assert.equal(
      (await handleTranslation(request(), config, backend(roles, null, calls))).status,
      403,
    );
  }
  assert.ok(calls.every((url) => url.startsWith(config.url)));
});

test("invalid batches are rejected before calling Cloudflare", async () => {
  for (const text of [[], ["   "], [42], Array(51).fill("x"), ["a".repeat(24001)]]) {
    const calls = [];
    assert.equal(
      (await handleTranslation(request(text), config, backend([], null, calls))).status,
      400,
    );
    assert.equal(calls.length, 0);
  }
});

test("provider quota, refusals, malformed, incomplete or truncated translations fail closed", async () => {
  for (const [result, status] of [
    [new Response("provider message", { status: 429 }), 429],
    [new Response("provider message", { status: 503 }), 502],
    [answer({}), 502],
    [answer({ t0: "" }), 502],
    [answer({ t0: "Hello", t1: "Extra" }), 502],
    [answer({ t0: "Hello" }, "length"), 502],
    [answer({ t0: "نادي التقنية" }), 502],
    [Response.json({ choices: [{ message: { content: "Sure!" } }] }), 502],
  ]) {
    const response = await handleTranslation(
      request(),
      config,
      backend([{ role: "super_admin" }], result),
    );
    assert.equal(response.status, status);
    const data = await response.json();
    assert.ok(!data.translations);
    assert.doesNotMatch(JSON.stringify(data), /provider message|test-only/);
  }
});

test("only service requests can update club usage and UTC periods stay separate", async () => {
  const db = new PGlite();
  try {
    await fakeSupabase(db, { serviceRole: true });
    await db.exec("create schema club_private; grant usage on schema public to service_role;");
    await applyMigration(db, "translation_usage");
    await db.exec(
      "insert into club_private.translation_usage values ((date_trunc('month',now() at time zone 'UTC')::date - 1),8,128)",
    );
    const meter = async (chars) =>
      (await db.query("select public.club_translation_usage($1) as value", [chars])).rows[0].value;
    for (const user of [null, id]) {
      await actAs(db, user);
      await assert.rejects(meter(20), /permission denied/);
      await assert.rejects(
        db.query("select * from club_private.translation_usage"),
        /permission denied/,
      );
    }
    await asService(db);
    assert.deepEqual((await meter(0)).day, { requests: 0, characters: 0 });
    await meter(15);
    await meter(10);
    const expected = { requests: 2, characters: 25 };
    assert.deepEqual(await meter(0), { day: expected, month: expected });
    await assert.rejects(meter(-1));
  } finally {
    await db.close();
  }
});

test("translate only paired nonempty Arabic fields, preserving formatting, links and unrelated fields", async () => {
  const { planTranslation } = await load("/src/components/club/admin/translate-content.ts");
  const { encodeRichText, richTextHtml } = await load("/src/lib/club/rich-text.ts");
  const values = {
    title: "نادي",
    title_en: "Old",
    description: encodeRichText(
      '<p>أهلاً <strong>بكم</strong> <a href="https://example.org">هنا</a></p>',
    ),
    description_en: "",
    summary: "  ",
    summary_en: "Keep",
    eventType: "ورشة",
    eventType_en: "",
    whatsapp: "private",
    certificateName_en: "Name",
    slug: "slug",
  };
  const plan = planTranslation(values);
  assert.equal(plan.overwrite, true);
  assert.deepEqual(plan.text, ["نادي", "أهلاً", "بكم", "هنا", "ورشة"]);
  const patch = plan.finish(["Club", "Hello", "all", "<here>", "Workshop"]);
  assert.deepEqual(Object.keys(patch).sort(), ["description_en", "eventType_en", "title_en"]);
  assert.match(
    richTextHtml(patch.description_en),
    /Hello <strong>all<\/strong> <a href="https:\/\/example.org\/".*>&lt;here&gt;<\/a>/,
  );
  assert.equal(patch.eventType_en, "Workshop");
  assert.equal(values.title_en, "Old");
  assert.equal(plan.current({ ...values, slug: "edited" }), true);
  assert.equal(plan.current({ ...values, title_en: "Manually edited" }), false);
  assert.equal(plan.current({ ...values, title: "آخر" }), false);
  assert.throws(() => plan.finish(["Club"]));
});

test("blank sources never erase English, and other paired fields remain editable", async () => {
  const { planTranslation } = await load("/src/components/club/admin/translate-content.ts");
  const blank = planTranslation({ title: "  ", title_en: "Keep" });
  assert.deepEqual(blank.text, []);
  assert.equal(blank.overwrite, false);
  for (const name of ["summary", "role", "partnershipType"]) {
    const plan = planTranslation({ [name]: "نص", [name + "_en"]: "" });
    assert.equal(plan.overwrite, false);
    assert.deepEqual(plan.finish(["Text"]), { [name + "_en"]: "Text" });
  }
});

test("saved fields and manual English edits are preserved while only changed Arabic is sent", async () => {
  const { planTranslation } = await load("/src/components/club/admin/translate-content.ts");
  const saved = { title: "عنوان", title_en: "My title", summary: "ملخص", summary_en: "My summary" };
  const changed = { ...saved, summary: "خبر" };
  const first = planTranslation(changed, saved);
  assert.deepEqual(first.text, ["خبر"]);
  assert.equal(first.overwrite, true);
  assert.deepEqual(first.finish(["News"]), { summary_en: "News" });
  assert.deepEqual(
    planTranslation({ ...changed, summary_en: "My revised copy" }, changed).text,
    [],
  );
  assert.deepEqual(planTranslation({ ...saved, title_en: "" }, saved).text, ["عنوان"]);
  const repeated = planTranslation({ title: "خبر", title_en: "", summary: "خبر", summary_en: "" });
  assert.deepEqual(repeated.text, ["خبر"]);
  assert.deepEqual(repeated.finish(["News"]), { title_en: "News", summary_en: "News" });
});

test("translations must preserve the official club and college names", async () => {
  const source = "نادي تكنولوجيا المعلومات في الكلية الجامعية للعلوم التطبيقية";
  const official = "IT Club at the University College of Applied Sciences (UCAS)";
  for (const t0 of [official, "Tech Club at the College of Applied Sciences"]) {
    const mock = backend([{ role: "media_editor" }], answer({ t0 }), [], { t0: source });
    const response = await handleTranslation(request([source]), config, mock);
    assert.equal(response.status, t0 === official ? 200 : 502);
  }
});

test("meter failure stops inference", async () => {
  const calls = [];
  const mock = backend([{ role: "media_editor" }], null, calls);
  const res = await handleTranslation(request(), config, async (url, init) =>
    url.endsWith("/rpc/club_translation_usage")
      ? new Response(null, { status: 500 })
      : mock(url, init),
  );
  assert.equal(res.status, 503);
  assert.equal(calls.length, 2);
});

test("restoring a cleared translation reuses this editor's cache", async () => {
  const { planTranslation } = await load("/src/components/club/admin/translate-content.ts");
  const plan = planTranslation(
    { title: "خبر", title_en: "" },
    { title: "خبر" },
    new Map([["خبر", "News"]]),
  );
  assert.equal(plan.needsTranslation, true);
  assert.deepEqual(plan.text, []);
  assert.deepEqual(plan.finish([]), { title_en: "News" });
});

test("missing translation deployment and connectivity errors are actionable without exposing server details", async () => {
  const { translationErrorCode, translationMessage } = await load(
    "/src/components/club/admin/translate-content.ts",
  );
  for (const [status, body, code] of [
    [404, { code: "NOT_FOUND", message: "Requested function was not found" }, "missing"],
    [503, { error: "meter" }, "meter"],
    [503, { error: "unavailable" }, "setup"],
    [401, { message: "Invalid JWT" }, "session"],
    [403, { error: "forbidden" }, "forbidden"],
    [429, { error: "busy" }, "busy"],
    [502, { error: "unavailable" }, "unavailable"],
    [502, { error: "private raw data" }, "unavailable"],
  ]) {
    assert.equal(await translationErrorCode(Response.json(body, { status })), code);
  }
  assert.equal(await translationErrorCode(new TypeError("fetch failed")), "network");
  assert.match(translationMessage("missing", true), /غير منشورة/);
  assert.match(translationMessage("missing", false), /not deployed/);
  assert.doesNotMatch(translationMessage("private raw data", true), /private/);
});
