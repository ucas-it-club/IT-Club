import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import vm from "node:vm";
import { createElement as h } from "react";
import ts from "typescript";
import { isTestMode, track } from "../src/lib/club/ask-track.ts";
import { club, close, hrefs, load, render, renderPage, text } from "./helpers/render.mjs";

after(close);

test("/ask shows the ice-breaker with no header, footer, notices or links", async () => {
  const markup = await renderPage("/ask");

  assert.match(text(markup), /Break the Ice/);
  assert.doesNotMatch(markup, /<nav|<footer|<a[\s>]/);
  assert.doesNotMatch(text(markup), /UCAS IT CLUB|انضم|الخصوصية/);
});

test("/ask is noindex", async () => {
  const { pageHead } = await load("/src/lib/club/page-route.ts");
  const robots = pageHead("ar", "ask", false, undefined).meta.find((tag) => tag.name === "robots");

  assert.match(robots.content, /noindex/);
});

test("robots.txt lets crawlers reach /ask so they can read its noindex", async () => {
  const { robotsTxt } = await load("/src/lib/club/seo.ts");

  assert.doesNotMatch(robotsTxt(), /\/ask/);
});

test("the site navigation never links to /ask", async () => {
  const markup = await renderPage("/en/about", club());

  assert.ok(!hrefs(markup).some((href) => /\/ask\b/.test(href)));
});

test("the sitemap leaves /ask out", async () => {
  let serve;
  const source = readFileSync("supabase/functions/sitemap/index.ts", "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(js, {
    exports: {},
    URL,
    URLSearchParams,
    AbortSignal,
    Response,
    fetch: async () => Response.json([]),
    Deno: {
      env: {
        get: (name) =>
          name === "SUPABASE_URL" ? "https://example.supabase.co" : '{"default":"test"}',
      },
      serve: (handler) => {
        serve = handler;
      },
    },
  });
  const response = await serve(new Request("https://example.test?site=https://club.example"));
  const xml = await response.text();

  assert.match(xml, /club\.example\/about/);
  assert.doesNotMatch(xml, /\/ask/);
});

const bootScript = async () => {
  const { BootScreen } = await load("/src/components/club/BootScreen.tsx");
  const markup = await render(h(BootScreen));

  return markup.match(/<script>([\s\S]*?)<\/script>/)[1];
};

test("the boot screen steps aside on /ask", async () => {
  const classes = [];
  vm.runInNewContext(await bootScript(), {
    location: { pathname: "/ask" },
    window: {},
    document: { documentElement: { classList: { add: (name) => classes.push(name) } } },
  });

  assert.deepEqual(classes, ["boot-seen"]);
});

const browser = (hostname, search = "") => {
  const beacons = [];
  const store = new Map();
  for (const [name, value] of Object.entries({
    location: { hostname, search },
    navigator: { sendBeacon: (url) => beacons.push(url) },
    document: { referrer: "" },
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
  }))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

  return beacons;
};

test("the page counts visits on the live site only", () => {
  const live = browser("ucas.example");
  track("/ask");
  assert.equal(live.length, 1);

  const local = browser("localhost");
  track("/ask");
  assert.equal(local.length, 0);

  const skipped = browser("ucas.example");
  track("/ask", true);
  assert.equal(skipped.length, 0);
});

test("?test turns test mode on until ?test=off", () => {
  browser("ucas.example", "?test");
  assert.equal(isTestMode(), true);

  globalThis.location.search = "";
  assert.equal(isTestMode(), true);

  globalThis.location.search = "?test=off";
  assert.equal(isTestMode(), false);
});
