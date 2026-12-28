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

test("Committees share the dashboard without the general inbox", async () => {
  const html = await workspace("events_editor", "en");
  assert.match(html, /uc-dashboard/);
  assert.match(html, /#agenda/);
  assert.doesNotMatch(html, /#admins|#joinRequests|#review|#news|#settings/);
  assert.match(text(html), /Events committee/);
});

for (const role of ["media_editor", "communications_editor", "partnerships_editor"]) {
  test(role + " uses the shared layout with only its own tools", async () => {
    const html = await workspace(role);
    assert.match(html, /uc-dashboard/);
    assert.match(html, /#account/);
    assert.match(html, /#dashboard/);
    assert.doesNotMatch(html, /#events|#agenda|#calendar|#admins|#settings|#review|#joinRequests/);
    for (const [id] of adminSections(role).tabs) assert.ok(html.includes("#" + id), id);
    if (role === "media_editor")
      assert.doesNotMatch(html, /#members|#partners|#media|#achievements/);
  });
}

test("The sidebar preserves dashboard links and committee-specific navigation", async () => {
  const dashboard = await workspace("super_admin");
  const sidebar = dashboard.match(
    /<aside class="admin-nav-panel admin-nav-desktop".*?<\/aside>/s,
  )?.[0];
  assert.ok(sidebar);
  assert.match(sidebar, /تثبيت القائمة/);
  assert.match(sidebar, /#admins/);
  assert.match(sidebar, /#agenda/);
  assert.match(sidebar, /#review/);
  assert.match(dashboard, /class="admin-nav-trigger"/);
  const committee = await workspace("events_editor", "en");
  assert.match(committee, /aria-label="Activities members"/);
  assert.match(committee, /aria-label="Pin sidebar"/);
  assert.doesNotMatch(committee, /club-admin-nav|#admins|Site settings/);
});
const { CollectionCard, LayerCard } = await load("/src/components/club/admin/LayerCard.tsx");
for (const kind of [
  "members",
  "partners",
  "events",
  "news",
  "media",
  "achievements",
  "contributions",
]) {
  test(kind + " use one keyboard-accessible card without nested actions", async () => {
    const title = "Club record";
    const item = {
      title: "سجل",
      title_en: title,
      images: [],
      publicationStatus: "draft",
      role_en: "President",
      committee: "administrative",
    };
    const props = { ar: false, kind, open: () => {} };
    const html = await render(
      ["members", "partners", "events", "news"].includes(kind)
        ? h(CollectionCard, { ...props, item })
        : h(LayerCard, { ...props, title }),
    );
    assert.match(html, /<button type="button" class="layer-card"/);
    assert.equal(html.match(/<button/g)?.length, 1);
    assert.match(text(html), /Club record/);
    assert.doesNotMatch(html, /<a |Edit|Delete|Preview/);
    if (kind === "members") assert.match(text(html), /Administrative board.*President/);
    if (kind === "news") assert.match(text(html), /Draft/);
  });
}
