import assert from "node:assert/strict";
import { after, test } from "node:test";
import { club, close, hrefs, renderPage, text } from "./helpers/render.mjs";

after(close);

const news = {
  id: "33333333-3333-4333-8333-333333333333",
  title: "إطلاق الموقع",
  title_en: "Website launch",
  description: "<p>أطلق النادي موقعه</p>",
  description_en: "<p>The club launched its website</p>",
  date: "2026-03-15",
  images: ["https://example.com/cover.jpg", "https://example.com/second.jpg"],
};

test("a news page shows its headline, date, author, body and photos", async () => {
  const markup = await renderPage("/en/news/1", club({ news: [news] }));
  const page = text(markup);

  assert.match(page, /Website launch/);
  assert.match(page, /March 15, 2026/);
  assert.match(page, /By UCAS IT Club/i);
  assert.match(page, /The club launched its website/);
  assert.match(markup, /<h1[^>]*>Website launch<\/h1>/);
  assert.match(
    markup,
    /<img[^>]*src="https:\/\/example.com\/cover.jpg"[^>]*alt="News cover image"/,
  );
  assert.match(
    markup,
    /<img[^>]*src="https:\/\/example.com\/second.jpg"[^>]*alt="Website launch — 2"/,
  );
});

test("a news page has one way back, a link in place of breadcrumbs", async () => {
  const markup = await renderPage("/en/news/1", club({ news: [news] }));

  assert.doesNotMatch(markup, /aria-label="Breadcrumb"/);
  assert.doesNotMatch(text(markup), /Back to list/);
  assert.match(markup, /<article[^>]*>[\s\S]*?<a[^>]*href="\/en\/news"[\s\S]*?<h1/);
});

test("a news page reads in Arabic at the Arabic address", async () => {
  const page = text(await renderPage("/news/1", club({ news: [news] })));

  assert.match(page, /إطلاق الموقع/);
  assert.match(page, /أطلق النادي موقعه/);
});

test("a news item without photos shows the club illustration and no note about it", async () => {
  const markup = await renderPage("/en/news/1", club({ news: [{ ...news, images: [] }] }));

  assert.doesNotMatch(text(markup), /will be added when available/);
  assert.match(markup, /<img[^>]*alt="UCAS IT Club illustration"/);
});

test("an unknown news item shows content not found with a way back to the news", async () => {
  const markup = await renderPage("/en/news/9", club({ news: [news] }));

  assert.match(text(markup), /Content not found/);
  assert.ok(hrefs(markup).includes("/en/news"));
});

test("an Arabic news page writes its date with English digits and a standard month", async () => {
  const page = text(await renderPage("/news/1", club({ news: [{ ...news, date: "2026-05-10" }] })));

  assert.match(page, /10 مايو 2026/);
  assert.doesNotMatch(page, /[٠-٩]|أيار/);
});
