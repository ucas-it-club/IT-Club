import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { close, load, render, renderPage, text } from "./helpers/render.mjs";

after(close);

const { SiteStatus } = await load("/src/components/club/SiteStatus.tsx");

const upcoming = {
  id: "55555555-5555-4555-8555-555555555555",
  slug: "workshop",
  title: "ورشة بايثون",
  date: "2099-05-10",
  status: "upcoming",
};

const strip = (markup) => markup.match(/<dl class="club-status"[\s\S]*?<\/dl>/)?.[0] ?? "";

test("the status strip shows on the home page only", async () => {
  assert.match(strip(await renderPage("/")), /UCAS/);
  assert.equal(strip(await renderPage("/events")), "");
  assert.equal(strip(await renderPage("/en/contact")), "");
});

test("a chip with no value is hidden instead of showing a dash", async () => {
  const markup = strip(await render(h(SiteStatus)));

  assert.doesNotMatch(markup, /—/);
  assert.doesNotMatch(text(markup), /زوار الموقع/);
  assert.doesNotMatch(text(markup), /الفعالية القادمة|ستُعلن قريبًا/);
});

test("the next event chip names the next Upcoming Event", async () => {
  const markup = strip(
    await render(h(SiteStatus), {
      data: { members: [], events: [upcoming], news: [], partners: [] },
    }),
  );

  assert.match(text(markup), /ورشة بايثون/);
});
