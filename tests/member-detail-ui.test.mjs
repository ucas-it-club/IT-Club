import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { club, close, hrefs, load, render, renderPage, text } from "./helpers/render.mjs";

after(close);

const sara = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "sara-ahmad",
  title: "سارة أحمد",
  title_en: "Sara Ahmad",
  role: "نائبة الرئيس",
  role_en: "Vice President",
  description: "<p>تحب الخوارزميات</p>",
  description_en: "<p>Loves algorithms</p>",
  githubUrl: "https://github.com/sara",
  linkedinUrl: "https://www.linkedin.com/in/sara",
  images: ["https://example.com/sara.jpg"],
};

test("member cards open the profile page by the member slug", async () => {
  const { default: TeamCards } = await load("/src/components/ui/information-drawer.tsx");
  const noSlug = { ...sara, id: "22222222-2222-4222-8222-222222222222", slug: undefined };

  const arabic = hrefs(await render(h(TeamCards, { teams: [sara, noSlug], lang: "ar" })));
  const english = hrefs(await render(h(TeamCards, { teams: [sara], lang: "en" }), { lang: "en" }));

  assert.deepEqual(arabic, ["/team/sara-ahmad", "/team/22222222-2222-4222-8222-222222222222"]);
  assert.deepEqual(english, ["/en/team/sara-ahmad"]);
});

test("a member whose profile is off gets a card with no link", async () => {
  const { default: TeamCards } = await load("/src/components/ui/information-drawer.tsx");
  const markup = await render(
    h(TeamCards, { teams: [{ ...sara, profileEnabled: false }], lang: "en" }),
    { lang: "en" },
  );

  assert.deepEqual(hrefs(markup), []);
  assert.match(text(markup), /Profile unavailable/);
});

test("a member profile shows the name, title, biography and social links", async () => {
  const markup = await renderPage("/en/team/sara-ahmad", club({ members: [sara] }));
  const page = text(markup);

  assert.match(page, /Sara Ahmad/);
  assert.match(page, /Vice President/);
  assert.match(page, /Loves algorithms/);
  assert.ok(hrefs(markup).includes("https://github.com/sara"));
  assert.ok(hrefs(markup).includes("https://www.linkedin.com/in/sara"));
  assert.match(markup, /<img[^>]*src="https:\/\/example.com\/sara.jpg"[^>]*alt="Sara Ahmad"/);
});

test("a member profile without a title falls back to club member", async () => {
  const page = text(
    await renderPage(
      "/team/sara-ahmad",
      club({ members: [{ ...sara, role: "", role_en: "", githubUrl: "" }] }),
    ),
  );

  assert.match(page, /عضو النادي التكنولوجي/);
  assert.doesNotMatch(page, /GitHub/);
});

test("an unknown member shows content not found with a way back to the team", async () => {
  const markup = await renderPage("/en/team/nobody", club({ members: [sara] }));

  assert.match(text(markup), /Content not found/);
  assert.ok(hrefs(markup).includes("/en/team"));
});

test("the member editor saves separate Arabic and English titles", async () => {
  const { contentEditorStrategy } = await load(
    "/src/components/club/admin/content-editor-strategies.ts",
  );
  const result = contentEditorStrategy("members").buildData({
    ar: false,
    values: { role: "نائب الرئيس", role_en: "Vice President" },
    committee: "media",
    gender: "female",
    status: "",
    eventRegistration: { enabled: false },
  });

  assert.equal(result.data.role, "نائب الرئيس");
  assert.equal(result.data.role_en, "Vice President");
});
