import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { club, close, load, render, text } from "./helpers/render.mjs";

after(close);

const { AdminWorkspace } = await load("/src/components/club/admin/AdminWorkspace.tsx");
const { adminSections } = await load("/src/lib/club/admin-sections.ts");

async function workspace(role, lang = "ar") {
  const client = new QueryClient();
  try {
    const data = club({
      events: [
        {
          id: "event-one",
          title: "ورشة برمجة",
          title_en: "Coding workshop",
          updatedAt: "2026-04-04T09:00:00Z",
        },
      ],
    }).data;
    return await render(
      h(
        QueryClientProvider,
        { client },
        h(AdminWorkspace, {
          role,
          user: { id: "test", email: "club@example.test" },
          sections: adminSections(role),
        }),
      ),
      { lang, data },
    );
  } finally {
    client.clear();
  }
}

test("The Arabic overview opens existing event records, uses the site grid and has no concept switcher", async () => {
  const html = await workspace("super_admin");
  assert.match(text(html), /نظرة عامة/);
  assert.match(html, /#events\/event-one/);
  assert.match(html, /class="club-bg-lines"/);
  assert.match(html, /#admins/);
  assert.match(html, /#calendar/);
  assert.match(html, /#add/);
  assert.doesNotMatch(html, /مقارنة التصوّرات|بيانات تجريبية|<dialog/);
});

test("Editors get the English dashboard without restricted editor management or news actions", async () => {
  const html = await workspace("editor", "en");
  assert.match(text(html), /Overview/);
  assert.match(text(html), /Coding workshop/);
  assert.doesNotMatch(html, /#admins|#settings|#news/);
});

test("A committee keeps its existing scoped workspace", async () => {
  const html = await workspace("events_editor", "en");
  assert.doesNotMatch(html, /uc-dashboard|#admins|#joinRequests/);
  assert.match(text(html), /Events committee/);
});
