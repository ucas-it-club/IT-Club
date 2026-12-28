import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { load, close, render } from "./helpers/render.mjs";
after(close);
async function form(kind, lang, memberRole = "super_admin") {
  const { ContentEditor } = await load("/src/components/club/admin/ContentEditor.tsx");
  const { NewsEditor } = await load("/src/components/club/admin/NewsEditor.tsx");
  const client = new QueryClient();
  const props = {
    kind,
    item: null,
    memberRole,
    manageEventSheets: true,
    onCancel() {},
    onDirtyChange() {},
    onSaved() {},
  };
  try {
    return await render(
      h(QueryClientProvider, { client }, h(kind === "news" ? NewsEditor : ContentEditor, props)),
      { lang },
    );
  } finally {
    client.clear();
  }
}
for (const lang of ["ar", "en"]) {
  test("each editor renders only its own fields in " + lang, async () => {
    const fields = {
      members: "graduationYear",
      partners: "partnershipType",
      events: "durationHours",
      news: "summary",
    };
    for (const [kind, name] of Object.entries(fields)) {
      const html = await form(kind, lang);
      assert.ok(html.includes('name="' + name + '"'), kind);
      for (const [other, field] of Object.entries(fields)) {
        if (kind !== other && !(kind === "events" && other === "news"))
          assert.ok(!html.includes('name="' + field + '"'), kind + " / " + field);
      }
      assert.match(html, lang === "ar" ? /حفظ ونشر/ : /Save and publish/);
      assert.equal(html.includes("Google Drive"), kind === "news" || kind === "events");
    }
  });
}
test("only super admins see private fields in a new member form", async () => {
  assert.match(await form("members", "en"), /name="whatsapp"/);
  assert.doesNotMatch(await form("members", "en", "events_editor"), /name="whatsapp"/);
});
