import assert from "node:assert/strict";
import { after, test } from "node:test";
import { club, close, load, renderPage, text } from "./helpers/render.mjs";

after(close);

const model = () => load("/src/lib/club/model.ts");
const marker = "::club-rich-text-v1::";

test("content needs a title and a description in one language, and a filled side its limits", async () => {
  const { contentSchema } = await model();
  const ok = (value) => contentSchema.safeParse(value).success;
  const blank = { title: "", title_en: "", description: "", description_en: `${marker}<p> </p>` };
  assert.ok(ok({ ...blank, title: "عنوان", description: "وصف" }));
  assert.ok(ok({ ...blank, title_en: "Title", description_en: "Text" }));
  assert.ok(!ok({ ...blank, title: "عنوان" }));
  assert.ok(!ok({ ...blank, description: "وصف" }));
  assert.ok(!ok({ ...blank, title: "عنوان", title_en: "A", description: "وصف" }));
});

test("an event type is enough in one language", async () => {
  const { eventDetailsSchema } = await model();
  const details = { eventTime: "10:00", durationMinutes: 60, eventType: "", eventType_en: "" };
  assert.ok(eventDetailsSchema.safeParse({ ...details, eventType_en: "Workshop" }).success);
  assert.ok(eventDetailsSchema.safeParse({ ...details, eventType: "ورشة" }).success);
  assert.ok(!eventDetailsSchema.safeParse(details).success);
});

test("a blank side of a pair is saved as null, and other columns are left alone", async () => {
  const { blankPairsToNull } = await model();
  assert.deepEqual(
    blankPairsToNull({
      title: "عنوان",
      title_en: "  ",
      description_en: `${marker}<p><br></p>`,
      name_en: "",
      participants: "",
      vision: "",
    }),
    {
      title: "عنوان",
      title_en: null,
      description_en: null,
      name_en: null,
      participants: "",
      vision: "",
    },
  );
});

test("the shown text falls back to the other language, both ways", async () => {
  const { local } = await model();
  assert.equal(local({ title: "", title_en: "Only English" }, "title", "ar"), "Only English");
  assert.equal(local({ title: "عربي", title_en: "" }, "title", "en"), "عربي");
});

test("a CSV row needs one name", async () => {
  const { checkImport, parseMemberCsv } = await load("/src/lib/club/member-import.ts");
  assert.deepEqual(parseMemberCsv("name_en,committee\nSara,media").missing, []);
  assert.deepEqual(parseMemberCsv("email\na@example.org").missing, [
    "name_ar / name_en",
    "committee",
  ]);
  const { records } = parseMemberCsv("name_ar,name_en,committee\n,Sara,media\n,,media\nس,,media");
  const rows = checkImport(records, { existing: [], canManage: () => true, whatsapp: true });
  assert.deepEqual(
    rows.map((row) => row.errors),
    [[], ["name"], ["name_ar"]],
  );
});

test("search tags for an item missing a language use the language it has", async () => {
  const { itemSeo, itemLd } = await load("/src/lib/club/seo.ts");
  const item = {
    id: "1",
    title: "عنوان",
    title_en: "",
    description: "نص الخبر",
    description_en: "",
  };
  const tags = itemSeo(item, "en", "/en/news/1", false);
  assert.match(tags.find((tag) => tag.title).title, /^عنوان \|/);
  assert.equal(tags.find((tag) => tag.name === "description").content, "نص الخبر");
  const article = itemLd(item, "en", "/en/news/1")["@graph"][1];
  assert.equal(article.headline, "عنوان");
  assert.equal(article.inLanguage, "ar");
  const english = { ...item, summary: "ملخص", description_en: "English body" };
  assert.equal(
    itemSeo(english, "en", "/en/news/1", false).find((tag) => tag.name === "description").content,
    "English body",
  );
});

test("an English address of an Arabic-only article keeps its title and both alternates", async () => {
  const { pageHead } = await load("/src/lib/club/page-route.ts");
  const item = { id: "1", title: "خبر", title_en: "", description: "نص", description_en: "" };
  const head = pageHead("en", "news/1", false, { item });
  assert.match(head.meta.find((tag) => tag.title).title, /^خبر \|/);
  assert.deepEqual(head.links.map((link) => link.hrefLang).filter(Boolean), [
    "ar",
    "en",
    "x-default",
  ]);
});

const event = {
  id: "55555555-5555-4555-8555-555555555555",
  title: "",
  title_en: "Git workshop",
  description: "",
  description_en: "<p>Learn Git</p>",
  eventType: "",
  eventType_en: "Workshop",
  date: "2099-05-10",
  status: "upcoming",
  images: [],
};

test("an Arabic page shows an English-only event, marked as English", async () => {
  const markup = await renderPage("/events/1", club({ events: [event] }));
  assert.match(markup, /<h1[^>]*lang="en"[^>]*>Git workshop<\/h1>/);
  assert.match(markup, /<h1[^>]*dir="ltr"/);
  assert.match(text(markup), /Learn Git/);
  assert.match(text(markup), /Workshop/);
});

test("an English page shows an Arabic-only partner under its Arabic name", async () => {
  const partner = { id: "p", title: "شريك", title_en: "", description: "وصف", description_en: "" };
  const markup = await renderPage("/en/partners/1", club({ partners: [partner] }));
  assert.match(markup, /<h1[^>]*lang="ar"[^>]*dir="rtl"[^>]*>\s*شريك\s*<\/h1>/);
});

test("list and home cards mark fallback-language text", async () => {
  const partner = { id: "p", title: "شريك", title_en: "", description: "وصف", description_en: "" };
  const list = await renderPage("/en/partners", club({ partners: [partner] }));
  assert.match(list, /<h2[^>]*lang="ar"[^>]*dir="rtl"[^>]*>(<[^>]*>)*شريك/);
  const home = await renderPage("/", club({ events: [event] }));
  assert.match(home, /<span[^>]*lang="en"[^>]*dir="ltr"[^>]*>Git workshop<\/span>/);
});
