import assert from "node:assert/strict";
import { after, test } from "node:test";
import { close, load } from "./helpers/render.mjs";

after(close);
const { adminSections } = await load("/src/lib/club/admin-sections.ts");

const cases = [
  [
    "super_admin",
    "Club administration",
    "مدير عام",
    "dashboard achievements media members events news partners contributions joinRequests contactMessages feedback settings admins",
    "members events news partners",
  ],
  [
    "editor",
    "Club administration",
    "محرر",
    "dashboard achievements media members events partners contributions joinRequests contactMessages feedback",
    "members events news partners",
  ],
  [
    "events_editor",
    "Events committee",
    "لجنة الفعاليات",
    "events contributions members achievements media",
    "events",
  ],
  [
    "communications_editor",
    "Public relations and media",
    "العلاقات العامة والإعلام",
    "news partners members achievements media",
    "news partners",
  ],
  [
    "partnerships_editor",
    "Partnerships committee",
    "لجنة الشراكات",
    "partners achievements media",
    "partners",
  ],
  ["media_editor", "Media committee", "لجنة الإعلام", "news", ""],
];

for (const [role, title, label, sections, stats] of cases) {
  test(role + " retains its heading, ordered sections and counters", () => {
    const config = adminSections(role);
    assert.equal(config.title[1], title);
    assert.equal(config.label[0], label);
    assert.deepEqual(
      config.tabs.map(([id]) => id),
      sections.split(" "),
    );
    assert.deepEqual(config.stats, stats ? stats.split(" ") : []);
    assert.equal(config.standalone, role === "media_editor");
    for (const [, names] of config.tabs) assert.ok(names[0] && names[1]);
  });
}

test("unknown and inherited names grant no workspace", () => {
  for (const role of ["", "guest", "__proto__", "constructor"])
    assert.equal(adminSections(role), null);
});
