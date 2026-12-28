import assert from "node:assert/strict";
import { after, test } from "node:test";
import { close, load } from "./helpers/render.mjs";

after(close);
const { adminSections } = await load("/src/lib/club/admin-sections.ts");
const { navigationGroups } = await load("/src/lib/club/admin-navigation.ts");

for (const role of [
  "super_admin",
  "editor",
  "events_editor",
  "communications_editor",
  "partnerships_editor",
  "media_editor",
]) {
  test(role + " sees each authorized section exactly once and no empty groups", () => {
    const { tabs } = adminSections(role);
    const groups = navigationGroups(tabs);
    assert.ok(groups.every(({ items }) => items.length));
    const expected = tabs.map(([key]) => key);
    if (!expected.includes("dashboard")) expected.push("dashboard");
    if (expected.includes("joinRequests")) expected.push("review");
    if (expected.includes("events")) expected.push("agenda");
    assert.deepEqual(groups.flatMap(({ items }) => items).sort(), expected.sort());
  });
}

test("editors cannot navigate to privileged sections", () => {
  const groups = navigationGroups(adminSections("editor").tabs);
  assert.ok(!groups.some(({ key }) => key === "settings"));
  assert.deepEqual(groups.find(({ key }) => key === "people").items, ["members", "contributions"]);
});

test("direct links never open unrelated committee pages", async () => {
  const { resolvePage } = await load("/src/lib/club/dashboard.ts");
  const { tabs } = adminSections("media_editor");
  for (const key of ["calendar", "agenda", "review", "events", "members", "admins", "settings"]) {
    assert.equal(resolvePage(key, tabs), "dashboard");
  }
  assert.equal(resolvePage("news", tabs), "news");
});
