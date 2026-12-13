import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { club, close, hrefs, load, render, renderPage, text } from "./helpers/render.mjs";

after(close);

function compile(path, context) {
  const source = readFileSync(path, "utf8").replaceAll("import.meta.env", "({ SSR: true })");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, URL, URLSearchParams, AbortSignal, Response, ...context });
  return exports;
}

test("public reads use one stable order and propagate cancellation", async () => {
  const controller = new AbortController();
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url: new URL(url), init });
    return Response.json([]);
  };
  const api = compile("src/lib/club/public-api.ts", { fetch: fetcher });
  await api.loadPublic(fetcher, controller.signal);
  const content = calls.find((c) => c.url.pathname.endsWith("club_partners"));
  assert.deepEqual(
    new Set(calls.map((call) => call.url.pathname.split("/").at(-1))),
    new Set([
      "club_members",
      "club_events",
      "club_news",
      "club_partners",
      "club_settings",
      "club_event_people",
      "club_event_partners",
    ]),
  );
  assert.deepEqual(content.url.searchParams.getAll("order"), ["updated_at.desc,id.asc"]);
  assert.notEqual(content.url.searchParams.get("select"), "*");
  controller.abort();
  assert.ok(calls.every((c) => c.init.signal.aborted));
});

test("events carry their people in display order, and a people failure fails the load", async () => {
  const event = {
    id: "event-1",
    slug: "demo",
    title: "فعالية",
    title_en: "Event",
    images: [],
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-01T10:00:00Z",
    updated_by: null,
  };
  const person = (order, name, role = "presenter") => ({
    id: "p" + order + role,
    event_id: "event-1",
    member_id: null,
    role,
    name,
    name_en: null,
    bio: "نبذة",
    bio_en: null,
    linkedin_url: null,
    github_url: null,
    display_order: order,
  });
  const fetcher = (people) => async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith("club_events")) return Response.json([event]);
    if (url.pathname.endsWith("club_event_people"))
      return people
        ? Response.json(people)
        : Response.json({ code: "PGRST205", message: "missing" }, { status: 404 });
    return Response.json([]);
  };
  const api = compile("src/lib/club/public-api.ts", { fetch: fetcher(null) });

  const loaded = await api.loadPublic(
    fetcher([person(1, "الثاني"), person(0, "منظم", "organizer"), person(0, "الأول")]),
  );
  const people = loaded.data.events[0].people;
  assert.deepEqual(JSON.parse(JSON.stringify(people.map((p) => [p.role, p.name]))), [
    ["organizer", "منظم"],
    ["presenter", "الأول"],
    ["presenter", "الثاني"],
  ]);
  assert.equal(people[1].memberId, undefined);

  await assert.rejects(api.loadPublic(fetcher(null)));
});

test("public partner reads return newly saved partnerships from the dedicated table", async () => {
  const fetcher = async (input) => {
    const url = new URL(input);

    if (!url.pathname.endsWith("club_partners")) return Response.json([]);

    return Response.json([
      {
        id: "partner-1",
        slug: null,
        title: "شريك تقني",
        title_en: "Technology partner",
        description: "وصف الشراكة",
        description_en: "Partnership description",
        images: [],
        partnership_type: null,
        created_at: "2026-10-08T10:59:23Z",
        updated_at: "2026-10-08T10:59:23Z",
        updated_by: null,
      },
    ]);
  };
  const api = compile("src/lib/club/public-api.ts", { fetch: fetcher });
  const result = await api.loadPublic(fetcher);

  assert.equal(result.data.partners.length, 1);
  assert.equal(result.data.partners[0].title, "شريك تقني");
});

function sitemap(fetcher) {
  let handler;
  compile("supabase/functions/sitemap/index.ts", {
    fetch: fetcher,
    Deno: {
      env: {
        get: (name) =>
          name === "SUPABASE_URL" ? "https://example.supabase.co" : '{"default":"test"}',
      },
      serve: (fn) => {
        handler = fn;
      },
    },
  });
  return () => handler(new Request("https://example.test?site=https://club.example"));
}

test("sitemap reads beyond one API page and numbers items oldest-first", async () => {
  const calls = [];
  const run = sitemap(async (input, init) => {
    const url = new URL(input);
    calls.push(url);
    assert.ok(init.signal);
    if (url.pathname.endsWith("club_settings")) return Response.json([{ team_visible: null }]);
    assert.equal(url.searchParams.get("order"), "updated_at.desc,id.asc");
    const offset = Number(url.searchParams.get("offset"));
    return Response.json(
      offset === 0
        ? Array.from({ length: 500 }, (_, i) => ({
            id: String(i),
            kind: "news",
            data: { date: `2026-09-${String((i % 27) + 1).padStart(2, "0")}` },
            created_at: "2026-09-27",
            updated_at: "2026-09-27",
          }))
        : offset === 500
          ? [
              {
                id: "last",
                kind: "news",
                data: { date: "2026-08-01" },
                created_at: "2026-08-01",
                updated_at: "2026-09-26",
              },
            ]
          : [],
    );
  });
  const response = await run();
  assert.equal(response.status, 200);
  assert.match(await response.text(), /news\/501/);
  assert.ok(calls.length >= 2);
});

test("sitemap omits the complete team section when administrators hide it", async () => {
  const calls = [];
  const response = await sitemap(async (input) => {
    const url = new URL(input);
    calls.push(url.pathname);
    if (url.pathname.endsWith("club_settings")) return Response.json([{ team_visible: false }]);
    return Response.json([]);
  })();

  assert.equal(response.status, 200);
  assert.doesNotMatch(await response.text(), /\/team/);
  assert.equal(
    calls.some((path) => path.endsWith("club_members")),
    false,
  );
});

test("sitemap upstream exceptions return an uncached 502", async () => {
  const response = await sitemap(async () => {
    throw new Error("offline");
  })();
  assert.equal(response.status, 502);
  assert.equal(response.headers.get("Cache-Control"), null);
});

test("SSR coalesces reads, retries failures, and bypasses caches at the origin", async () => {
  let loads = 0;
  let fail = true;
  const fetches = [];
  const api = compile("src/lib/club/ssr-data.ts", {
    require: (name) =>
      name.includes("ClubProvider")
        ? { clubPublicKey: ["club-public"] }
        : {
            configured: true,
            loadPublic: async (fetcher) => {
              loads++;
              if (fail) throw new Error("offline");
              await fetcher("https://example.test");
              return { data: {} };
            },
          },
    fetch: async (_url, init) => {
      fetches.push(init);
      return Response.json([]);
    },
  });
  const client = {
    ensureQueryData: (options) => options.queryFn(),
    fetchQuery: (options) => options.queryFn(),
  };
  await api.loadClubData(client);
  fail = false;
  await Promise.all([api.loadClubData(client), api.loadClubData(client)]);
  assert.equal(loads, 2);
  assert.equal(fetches[0].cache, "no-store");
  await api.refreshClubData(client);
  assert.equal(loads, 3);
  assert.equal(fetches[1].cache, "no-store");
  assert.equal(fetches[1].cf, undefined);
});

test("SSR public data survives worker-isolate restarts in the edge cache", async () => {
  const stored = new Map();
  const cache = {
    async match(request) {
      return stored.get(request.url)?.clone();
    },
    async put(request, response) {
      stored.set(request.url, response.clone());
    },
  };
  let originLoads = 0;
  const context = {
    Request,
    caches: { default: cache },
    fetch: async () => Response.json([]),
    require: (name) =>
      name.includes("ClubProvider")
        ? { clubPublicKey: ["club-public"] }
        : {
            configured: true,
            loadPublic: async () => {
              originLoads++;
              return { data: { members: [] }, settings: { email: "club@example.test" } };
            },
          },
  };
  const client = {
    ensureQueryData: (options) => options.queryFn(),
    fetchQuery: (options) => options.queryFn(),
  };

  await compile("src/lib/club/ssr-data.ts", context).loadClubData(client);
  await compile("src/lib/club/ssr-data.ts", context).loadClubData(client);

  assert.equal(originLoads, 1);
  assert.equal(stored.size, 1);
});

test("floating join waits for the real registration capacity", async () => {
  const { FloatingJoin } = await load("/src/components/club/FloatingJoin.tsx");
  const join = async (registrationOpen, registration) => {
    const client = new QueryClient();
    if (registration) client.setQueryData(["club-registration"], registration);
    const markup = await render(
      h(QueryClientProvider, { client }, h(FloatingJoin, { ar: false })),
      { lang: "en", settings: { registrationOpen } },
    );
    client.clear();
    return hrefs(markup).includes("/en/join");
  };
  const capacity = { enabled: true, open: true, limit: 100, count: 10, remaining: 90 };

  assert.equal(await join(true, capacity), true);
  assert.equal(await join(false, capacity), false);
  assert.equal(await join(true, undefined), false);
  assert.equal(await join(true, { ...capacity, count: 100, remaining: 0 }), false);
});

test("admin article search matches Arabic, English, dates, and ignores Arabic marks", () => {
  const richText = compile("src/lib/club/rich-text.ts", {});
  const { matchesArticleSearch } = compile("src/lib/club/admin-search.ts", {
    require: (name) => {
      if (name === "./rich-text") return richText;
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  const item = {
    id: "event-1",
    title: "فَعَّاليةُ البرمجة",
    title_en: "Programming Day",
    description: richText.encodeRichText("<p>لقاء طلابي</p>"),
    description_en: "Student gathering",
    date: "2026-10-20",
  };

  assert.equal(matchesArticleSearch(item, "فعالية البرمجة"), true);
  assert.equal(matchesArticleSearch(item, "student"), true);
  assert.equal(matchesArticleSearch(item, "2026-10"), true);
  assert.equal(matchesArticleSearch(item, "روبوتات"), false);
  assert.equal(matchesArticleSearch(item, ""), true);
});

test("rich text preserves supported formatting and removes unsafe markup", () => {
  const richText = compile("src/lib/club/rich-text.ts", {});
  const value = richText.encodeRichText(
    '<h2>عنوان</h2><p><strong>نص</strong> <a href="https://example.com">رابط</a></p><img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:alert(1)">خطر</a>',
  );
  const html = richText.richTextHtml(value);

  assert.match(html, /<h2>عنوان<\/h2>/);
  assert.match(html, /<strong>نص<\/strong>/);
  assert.match(html, /href="https:\/\/example\.com\/"/);
  assert.doesNotMatch(html, /<script|<img|onerror|javascript:/i);
  assert.match(richText.plainRichText(value), /عنوان/);
  const goals = richText.splitRichText(
    richText.encodeRichText("<strong>الهدف الأول</strong><br><em>الهدف الثاني</em>"),
  );
  assert.equal(goals.length, 2);
  assert.match(richText.richTextHtml(goals[0]), /<strong>/);
});

test("the footer never renders an application link", async () => {
  for (const url of ["/en/about", "/about"]) {
    const markup = await renderPage(url, club({}, { registrationOpen: true }));
    const footer = markup.match(/<footer[\s\S]*<\/footer>/)[0];

    assert.ok(!hrefs(footer).some((href) => /\/join\b/.test(href)));
    assert.doesNotMatch(text(footer), /Apply to join|طلب الانضمام/);
  }
});
