import assert from "node:assert/strict";
import { createElement as h } from "react";
import { after, test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { close, load, render, text } from "./helpers/render.mjs";

after(close);

const lib = () => load("/src/lib/club/resources.ts");

const resource = (id, extra) => ({
  id,
  title: "",
  title_en: id,
  description: "",
  description_en: "",
  url: "https://example.org/a",
  track: "web",
  type: "course",
  level: "beginner",
  content_language: "en",
  cost: "free",
  featured: false,
  display_order: null,
  status: "published",
  ...extra,
});

test("a resource needs a title in one language and an https link", async () => {
  const { resourceProblem } = await lib();
  const ok = (extra) => resourceProblem(resource("Docs", extra)) === null;
  assert.ok(ok({}));
  assert.ok(ok({ title: "توثيق", title_en: "" }));
  assert.ok(!ok({ title_en: "  " }));
  assert.ok(!ok({ title: "ع" }));
  assert.ok(!ok({ url: "http://example.org" }));
  assert.ok(!ok({ url: "https://example.org/a b" }));
  assert.ok(!ok({ description: "x".repeat(301) }));
  assert.ok(!ok({ display_order: 0 }));
  assert.ok(!ok({ display_order: 1.5 }));
});

test("resources group by track, roadmaps first, then order, level and title", async () => {
  const { groupResources } = await lib();
  const groups = groupResources([
    resource("sec", { track: "security" }),
    resource("intermediate", { level: "intermediate" }),
    resource("beta"),
    resource("alpha"),
    resource("second", { display_order: 2 }),
    resource("first", { display_order: 1, level: "advanced" }),
    resource("map", { type: "roadmap", level: "advanced" }),
    resource("app", { track: "mobile" }),
  ]);
  assert.deepEqual(
    groups.map(([[track], items]) => [track, items.map((item) => item.id)]),
    [
      ["mobile", ["app"]],
      ["web", ["map", "first", "second", "alpha", "beta", "intermediate"]],
      ["security", ["sec"]],
    ],
  );
});

test("the admin list shows each track with its resources and their tags", async () => {
  const { ResourcesWorkspace } = await load("/src/components/club/admin/ResourcesWorkspace.tsx");
  const { resourcesKey } = await load("/src/lib/club/admin-queries.ts");
  const queryClient = new QueryClient();
  queryClient.setQueryData(resourcesKey, [
    resource("Frontend roadmap", { type: "roadmap" }),
    resource("x", { track: "security", title: "تحدي", title_en: "", status: "draft" }),
  ]);

  const page = text(
    await render(
      h(
        QueryClientProvider,
        { client: queryClient },
        h(ResourcesWorkspace, { ar: false, onDirtyChange: () => {} }),
      ),
      { lang: "en" },
    ),
  ).replaceAll("<!-- -->", "");
  queryClient.clear();

  for (const part of [
    "Websites",
    "Frontend roadmap",
    "Roadmap · Beginner · English",
    "Cybersecurity",
    "تحدي",
    "Draft",
    "Add resource",
  ])
    assert.ok(page.includes(part), part);
  assert.ok(!page.includes("Mobile apps"), "empty tracks are left out");
});
