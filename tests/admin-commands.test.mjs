import assert from "node:assert/strict";
import { after, test } from "node:test";
import { close, load } from "./helpers/render.mjs";
after(close);
const { commands, filterCommands, shortcut } = await load("/src/lib/club/admin-commands.ts");
const { adminSections } = await load("/src/lib/club/admin-sections.ts");
const entries = {
  members: [],
  partners: [],
  events: [{ id: "1", title: "مُلتقى التقنية", title_en: "Tech Forum" }],
  news: [{ id: "2", title: "خبر", title_en: "Forum" }],
};
const rows = commands(adminSections("super_admin").tabs, entries, true);
const paths = (q) => filterCommands(rows, q).map((r) => r.hash);
test("matches either language and ranks exact titles above partial matches", () => {
  assert.deepEqual(paths("ملتقى"), ["events/1"]);
  assert.deepEqual(paths("FORUM"), ["news/2", "events/1"]);
  assert.ok(paths("create event").includes("events/new"));
  assert.ok(paths("settings").includes("settings"));
  assert.deepEqual(paths("xyz123"), []);
});
test("restricted roles cannot find hidden actions, items or sections", () => {
  const limited = commands(adminSections("events_editor").tabs, entries, false);
  assert.ok(limited.some((r) => r.hash === "events/new"));
  assert.ok(!limited.some((r) => /^(news|admins|settings|partners)/.test(r.hash)));
});
test("shortcuts respect text entry, composition and browser modifiers", () => {
  assert.equal(shortcut({ ctrlKey: true, code: "KeyK" }, true), "search");
  assert.equal(shortcut({ metaKey: true, code: "KeyS" }, true), "save");
  assert.equal(shortcut({ key: "?" }, false), "help");
  for (const event of [
    { key: "?" },
    { ctrlKey: true, shiftKey: true, code: "KeyS" },
    { metaKey: true, code: "KeyK", isComposing: true },
    { ctrlKey: true, altKey: true, code: "KeyK" },
  ])
    assert.equal(shortcut(event, true), undefined);
});
