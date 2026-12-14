import assert from "node:assert/strict";
import { after, test } from "node:test";
import { club, close, hrefs, renderPage, text } from "./helpers/render.mjs";

after(close);

const instagram = "https://www.instagram.com/ucas_it_club";
const spoken = (markup) => text(markup).replace(/ \./g, ".");
const main = (markup) => markup.match(/<main[\s\S]*<\/main>/)[0];
const news = {
  id: "33333333-3333-4333-8333-333333333333",
  title: "إطلاق الموقع",
  title_en: "Website launch",
  description: "<p>أطلق النادي موقعه</p>",
  description_en: "<p>The club launched its website</p>",
  date: "2026-03-15",
  images: [],
};

test("the empty English news page keeps its heading and points to events and Instagram", async () => {
  const body = main(await renderPage("/en/news", club({}, { instagram })));

  assert.match(body, /<h1[^>]*>News<\/h1>/);
  assert.match(spoken(body), /No news yet\. See our past events or follow us on Instagram\./);
  assert.deepEqual(
    hrefs(body).filter((href) => href === "/en/events" || href === instagram),
    ["/en/events", instagram],
  );
});

test("the empty Arabic news page says the same in Arabic", async () => {
  const body = main(await renderPage("/news", club({}, { instagram })));

  assert.match(body, /<h1[^>]*>الأخبار<\/h1>/);
  assert.match(
    spoken(body),
    /لا توجد أخبار بعد\. يمكنك مشاهدة الفعاليات السابقة أو متابعتنا على إنستغرام\./,
  );
  assert.ok(hrefs(body).includes("/events"));
  assert.ok(hrefs(body).includes(instagram));
});

test("the empty news page leaves out the Instagram link when none is set", async () => {
  const body = main(await renderPage("/en/news", club()));

  assert.match(text(body), /No news yet\./);
  assert.ok(hrefs(body).includes("/en/events"));
  assert.ok(!hrefs(body).some((href) => href.includes("instagram")));
});

test("a news page with items shows no empty-state text", async () => {
  const body = main(await renderPage("/en/news", club({ news: [news] }, { instagram })));

  assert.match(text(body), /Website launch/);
  assert.doesNotMatch(text(body), /No news yet/);
  assert.ok(!hrefs(body).includes(instagram));
});

for (const [lang, url, links] of [
  ["English", "/en/nope", ["/en", "/en/events", "/en/contact"]],
  ["Arabic", "/nope", ["/", "/events", "/contact"]],
]) {
  test(`the ${lang} 404 page links to home, events and contact`, async () => {
    const body = main(await renderPage(url, club()));

    assert.match(text(body), /Page not found|الصفحة غير موجودة/);
    for (const link of links) assert.ok(hrefs(body).includes(link), `${link} in ${hrefs(body)}`);
  });
}
