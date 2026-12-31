import assert from "node:assert/strict";
import { after, test } from "node:test";
import { handleTranslation } from "../supabase/functions/translate-content/index.ts";
import { close, load } from "./helpers/render.mjs";

after(close);
const config = { url: "https://example.supabase.co", key: "public-key", deepl: "test-only" };
const id = "11111111-0000-4000-8000-111111111111";
function request(text = ["نادي التقنية"], kind = "news", authorization = "Bearer session") {
  return new Request("https://example.org", {
    method: "POST",
    headers: { authorization },
    body: JSON.stringify({ kind, text }),
  });
}

function backend(roles, result, calls = []) {
  return async (url, init) => {
    calls.push(url);
    if (url.startsWith(config.url)) {
      assert.equal(init.headers.authorization, "Bearer session");
      assert.equal(init.headers.apikey, config.key);
      if (url.endsWith("/auth/v1/user")) return Response.json({ id });
      assert.equal(new URL(url).searchParams.get("id"), "eq." + id);
      return Response.json(roles);
    }
    assert.equal(url, "https://api-free.deepl.com/v2/translate");
    assert.equal(init.headers.Authorization, "DeepL-Auth-Key test-only");
    assert.deepEqual(JSON.parse(init.body), {
      text: ["نادي التقنية"],
      source_lang: "AR",
      target_lang: "EN-US",
    });
    return result;
  };
}

test("an authenticated news editor receives English text, with no credentials in the reply", async () => {
  const http = backend(
    [{ role: "media_editor" }],
    Response.json({ translations: [{ text: "IT Club" }] }),
  );
  const response = await handleTranslation(request(), config, http);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { translations: ["IT Club"] });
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

test("invalid batches are rejected before calling DeepL", async () => {
  for (const text of [[], ["   "], [42], Array(51).fill("x"), ["a".repeat(24001)]]) {
    const calls = [];
    assert.equal(
      (await handleTranslation(request(text), config, backend([], null, calls))).status,
      400,
    );
    assert.equal(calls.length, 0);
  }
});

test("quota and invalid responses never return a partial translation or raw provider errors", async () => {
  for (const [result, status] of [
    [new Response("provider message", { status: 456 }), 429],
    [new Response("provider message", { status: 503 }), 502],
    [Response.json({ translations: [] }), 502],
    [Response.json({ translations: [{ text: " " }] }), 502],
  ]) {
    const response = await handleTranslation(
      request(),
      config,
      backend([{ role: "super_admin" }], result),
    );
    assert.equal(response.status, status);
    const data = await response.json();
    if (status === 429) assert.equal(data.error, "quota");
    assert.ok(!data.translations);
    assert.doesNotMatch(JSON.stringify(data), /provider message|test-only/);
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
