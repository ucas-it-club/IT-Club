import assert from "node:assert/strict";
import { after, test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { isNotFound, isRedirect } from "@tanstack/react-router";
import { club, close, load, renderPage, text } from "./helpers/render.mjs";

after(close);

const sara = { id: "11111111-1111-4111-8111-111111111111", slug: "sara", title: "سارة" };
const hidden = {
  id: "22222222-2222-4222-8222-222222222222",
  slug: "hidden",
  title: "مخفي",
  profileEnabled: false,
};
const older = {
  id: "33333333-3333-4333-8333-333333333333",
  slug: "older",
  title: "قديم",
  date: "2026-01-01",
};
const newer = {
  id: "44444444-4444-4444-8444-444444444444",
  slug: "newer",
  title: "جديد",
  date: "2026-02-01",
};
const site = club({ members: [sara, hidden], news: [older, newer] });

const answer = async (lang, splat, loaded = site) => {
  const { loadPage } = await load("/src/lib/club/page-route.ts");
  const { clubPublicKey } = await load("/src/lib/club/public-api.ts");
  const queryClient = new QueryClient();
  queryClient.setQueryData(clubPublicKey, loaded);

  try {
    const result = await loadPage(queryClient, lang, splat);
    return { page: result.item?.id ?? "shown" };
  } catch (error) {
    if (isRedirect(error))
      return { redirect: error.options.href, status: error.options.statusCode };
    if (isNotFound(error)) return { notFound: true };
    throw error;
  } finally {
    queryClient.clear();
  }
};

test("a fixed page or section at its own address is shown", async () => {
  assert.deepEqual(await answer("ar", "about"), { page: "shown" });
  assert.deepEqual(await answer("en", "news"), { page: "shown" });
  assert.deepEqual(await answer("en", "team"), { page: "shown" });
});

test("the members address moves to the team address", async () => {
  assert.deepEqual(await answer("ar", "members"), { redirect: "/team", status: 301 });
  assert.deepEqual(await answer("en", "members/sara"), { redirect: "/en/team/sara", status: 301 });
});

test("a news item is shown at its public number, and other references move there", async () => {
  assert.deepEqual(await answer("en", "news/2"), { page: newer.id });
  assert.deepEqual(await answer("en", `news/${older.id}`), { redirect: "/en/news/1", status: 301 });
  assert.deepEqual(await answer("ar", "news/newer"), { redirect: "/news/2", status: 301 });
});

test("a member is shown at their slug, and their id moves there", async () => {
  assert.deepEqual(await answer("en", "team/sara"), { page: sara.id });
  assert.deepEqual(await answer("en", `team/${sara.id}`), {
    redirect: "/en/team/sara",
    status: 301,
  });
});

test("unknown addresses answer not found", async () => {
  globalThis.fetch = async () => Response.json([]);

  assert.deepEqual(await answer("en", "nope"), { notFound: true });
  assert.deepEqual(await answer("en", "about/extra"), { notFound: true });
  assert.deepEqual(await answer("en", "news/1/extra"), { notFound: true });
  assert.deepEqual(await answer("en", "news/Not_A_Slug"), { notFound: true });
  assert.deepEqual(await answer("en", "news/missing-story"), { notFound: true });
});

test("/ask has no English version", async () => {
  assert.deepEqual(await answer("ar", "ask"), { page: "shown" });
  assert.deepEqual(await answer("en", "ask"), { notFound: true });
});

test("a member whose profile is off answers not found", async () => {
  assert.deepEqual(await answer("en", "team/hidden"), { notFound: true });
});

test("the first item of an empty section is shown before the cache expires", async () => {
  const first = { id: "55555555-5555-4555-8555-555555555555", slug: "first", images: [] };
  const tables = [];
  globalThis.fetch = async (url) => {
    const table = new URL(url).pathname.split("/").at(-1);
    tables.push(table);
    return Response.json(table === "club_partners" ? [first] : []);
  };

  assert.deepEqual(await answer("en", "partners"), { page: "shown" });
  assert.equal(tables[0], "club_partners");
  assert.ok(tables.includes("club_settings"), "the stale data is reloaded");
});

test("an empty section is not turned into a 404 when the check fails", async () => {
  globalThis.fetch = async () => {
    throw new Error("offline");
  };

  assert.deepEqual(await answer("en", "partners"), { page: "shown" });
});

test("a hidden team answers not found without asking the database", async () => {
  globalThis.fetch = async () => assert.fail("no request expected");

  const hiddenTeam = club({ members: [sara] }, { teamVisible: false });
  assert.deepEqual(await answer("en", "team", hiddenTeam), { notFound: true });
});

test("a hidden or empty section answers not found", async () => {
  globalThis.fetch = async () => Response.json([]);

  const hiddenTeam = club({ members: [sara] }, { teamVisible: false });

  assert.deepEqual(await answer("en", "team", hiddenTeam), { notFound: true });
  assert.deepEqual(await answer("en", "partners"), { notFound: true });
});

test("old /club addresses move to the current page", async () => {
  const { Route } = await load("/src/routes/club.$.tsx");
  const { clubPublicKey } = await load("/src/lib/club/public-api.ts");
  const queryClient = new QueryClient();
  queryClient.setQueryData(clubPublicKey, site);
  const moved = async (splat) => {
    try {
      await Route.options.loader({ context: { queryClient }, params: { _splat: splat } });
    } catch (error) {
      return error.options.href;
    }
  };

  assert.equal(await moved(`news/${newer.id}`), "/news/2");
  assert.equal(await moved("about/"), "/about");
  queryClient.clear();
});

test("each address shows its own page", async () => {
  assert.match(text(await renderPage("/en/about", site)), /About/);
  assert.match(text(await renderPage("/en/news/2", site)), /جديد/);
  assert.match(text(await renderPage("/en/nowhere", site)), /Page not found/);
});
