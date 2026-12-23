import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { club, close, hrefs, load, render, renderPage, text } from "./helpers/render.mjs";

after(close);

const links = {
  instagram: "https://instagram.com/ucas.it.club",
  facebook: "https://facebook.com/ucas.it.club",
};
const main = (markup) => markup.match(/<main[\s\S]*<\/main>/)[0];
const h1s = (markup) =>
  [...markup.matchAll(/<h1[\s>][\s\S]*?<\/h1>/g)].map(([h]) => text(h).trim());

const closedCopy = {
  "/join": {
    h1: "الانضمام إلى النادي",
    sentence: "باب الانضمام مغلق حاليًا. استخدم الروابط أدناه لتعرف متى يُفتح من جديد.",
    contact: "/contact",
  },
  "/en/join": {
    h1: "Joining the club",
    sentence:
      "Applications are closed right now. Use the links below to hear when they open again.",
    contact: "/en/contact",
  },
};

for (const [url, copy] of Object.entries(closedCopy))
  for (const [state, settings] of [
    ["off", { ...links, registrationOpen: false }],
    ["missing", links],
  ])
    test(`${url} with applications ${state} shows one heading, the sentence and follow links`, async () => {
      const markup = await renderPage(url, club({}, settings));
      const page = main(markup);

      assert.deepEqual(h1s(markup), [copy.h1]);
      assert.ok(text(page).includes(copy.sentence));
      assert.deepEqual(hrefs(page), [links.instagram, links.facebook, copy.contact]);
      assert.doesNotMatch(text(page), /Checking|جارٍ التحقق/);
    });

test("a link whose URL is empty in the club settings is left out of the closed page", async () => {
  const markup = await renderPage("/join", club({}, { instagram: "", facebook: links.facebook }));

  assert.deepEqual(hrefs(main(markup)), [links.facebook, "/contact"]);
});

test("with both follow links empty the closed page offers only Contact and tells no one to follow", async () => {
  const markup = await renderPage("/join", club({}, { instagram: "", facebook: "" }));
  const page = main(markup);

  assert.deepEqual(hrefs(page), ["/contact"]);
  assert.doesNotMatch(text(page), /follow|تابعنا|إنستغرام|فيسبوك|Instagram|Facebook/i);
});

test("a follow link that is not https is left out of the closed page", async () => {
  const markup = await renderPage(
    "/join",
    club({}, { instagram: "http://instagram.com/ucas.it.club", facebook: links.facebook }),
  );

  assert.deepEqual(hrefs(main(markup)), [links.facebook, "/contact"]);
});

test("while the club data loads the join page shows neither the closed card nor the form", async () => {
  const markup = await renderPage("/join", null);
  const page = main(markup);

  assert.match(page, /role="status"/);
  assert.doesNotMatch(text(page), /مغلق|closed/);
  assert.doesNotMatch(page, /<form/);
});

test("with applications open the form renders at once with no checking text", async () => {
  for (const [url, heading] of [
    ["/join", "أي لجنة تريد الانضمام إليها؟"],
    ["/en/join", "Which committee do you want to join?"],
  ]) {
    const markup = await renderPage(url, club({}, { ...links, registrationOpen: true }));

    assert.match(markup, /<form/);
    assert.ok(text(markup).includes(heading));
    assert.doesNotMatch(text(markup), /Checking|جارٍ التحقق|closed|مغلق/);
  }
});

test("the join page asks no server whether applications are open", async () => {
  const realFetch = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    return Response.json({});
  };
  try {
    await renderPage("/join", club({}, { registrationOpen: true }));
    await renderPage("/join", club({}, { registrationOpen: false }));
  } finally {
    globalThis.fetch = realFetch;
  }

  assert.deepEqual(asked, []);
});

test("the application received screen has a level one heading that keeps its role", async () => {
  const { ApplicationReceived } = await load("/src/components/club/CommitteeForm.tsx");

  for (const [lang, heading] of [
    ["ar", "وصل طلبك. شكراً لك!"],
    ["en", "Application received. Thank you!"],
  ]) {
    const markup = await render(h(ApplicationReceived, { lang, committee: ["الإعلام", "Media"] }), {
      lang,
    });

    assert.deepEqual(h1s(markup), [heading]);
    assert.doesNotMatch(markup, /<h1[^>]*role=/);
  }
});
