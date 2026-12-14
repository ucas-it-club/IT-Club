import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { close, club, hrefs, load, render, renderPage, text } from "./helpers/render.mjs";

after(close);

const instagram = "https://instagram.com/ucas_it";
const states = {
  on: { registrationOpen: true, instagram },
  off: { registrationOpen: false, instagram },
  missing: { instagram },
};

const home = (lang, settings) => renderPage(lang === "en" ? "/en" : "/", club({}, settings));
const joinHref = (lang) => (lang === "en" ? "/en/join" : "/join");
const contactHref = (lang) => (lang === "en" ? "/en/contact" : "/contact");

for (const lang of ["ar", "en"]) {
  const words = {
    ar: { open: "التسجيل مفتوح", join: "انضم إلى النادي", follow: "تابعنا على إنستغرام" },
    en: { open: "Registration open", join: "Join the club", follow: "Follow us on Instagram" },
  }[lang];

  test(`${lang}: applications open shows the open line and a join link`, async () => {
    const markup = await home(lang, states.on);

    assert.match(text(markup), new RegExp(words.open));
    assert.match(text(markup), new RegExp(words.join));
    assert.ok(hrefs(markup).includes(joinHref(lang)));
    assert.doesNotMatch(text(markup), new RegExp(words.follow));
  });

  for (const state of ["off", "missing"]) {
    test(`${lang}: applications ${state} offers Instagram, no open line, no join link`, async () => {
      const markup = await home(lang, states[state]);
      const hero = markup.slice(markup.indexOf('class="bh'), markup.indexOf("bh-cue"));

      assert.doesNotMatch(text(markup), new RegExp(words.open));
      assert.doesNotMatch(text(hero), new RegExp(words.join));
      assert.match(text(markup), new RegExp(words.follow));
      assert.ok(hrefs(markup).includes(instagram));
      assert.ok(!hrefs(markup).includes(joinHref(lang)), "no join link anywhere on the page");
      assert.doesNotMatch(text(markup), /closed|مغلق/i);
    });
  }

  test(`${lang}: an empty Instagram link sends the call to action to contact`, async () => {
    const markup = await home(lang, { registrationOpen: false, instagram: "" });
    const link = markup.match(
      /<a[^>]*href="([^"]*)"[^>]*>(?:(?!<\/a>)[\s\S])*?Follow us on Instagram|<a[^>]*href="([^"]*)"[^>]*>(?:(?!<\/a>)[\s\S])*?تابعنا على إنستغرام/,
    );

    assert.ok(link, "call to action is still present");
    assert.equal(link[1] ?? link[2], contactHref(lang));
  });

  test(`${lang}: the floating join button shows only when applications are open`, async () => {
    const floating = (markup) => markup.includes('class="club-join-bubble"');

    assert.equal(floating(await home(lang, states.on)), true);
    assert.equal(floating(await home(lang, states.off)), false);
    assert.equal(floating(await home(lang, states.missing)), false);
  });
}

test("the floating join button needs no query client and makes no request", async () => {
  const { FloatingJoin } = await load("/src/components/club/FloatingJoin.tsx");
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (...args) => {
    calls.push(args);
    return Response.json({});
  };

  try {
    // render() mounts no QueryClientProvider, so a query hook here would throw.
    const markup = await render(h(FloatingJoin, { ar: false }), {
      lang: "en",
      settings: { registrationOpen: true },
    });

    assert.ok(hrefs(markup).includes("/en/join"));
    assert.deepEqual(calls, []);
  } finally {
    globalThis.fetch = realFetch;
  }
});
