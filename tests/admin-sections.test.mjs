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

const names = {
  super_admin: [
    "لوحة إدارة النادي",
    "Super admin",
    "نظرة عامة|إنجازات النادي|مكتبة الصور|الفريق|الفعاليات|الأخبار|الشراكات|المساهمات|طلبات الانضمام|الرسائل|ملاحظات الموقع|إعدادات الموقع|المحررون",
    "Overview|Achievements|Media library|Team|Events|News|Partners|Contributions|Applications|Messages|Site feedback|Site settings|Editors",
  ],
  editor: [
    "لوحة إدارة النادي",
    "Editor",
    "نظرة عامة|إنجازات النادي|مكتبة الصور|الفريق|الفعاليات|الشراكات|المساهمات|طلبات الانضمام|الرسائل|ملاحظات الموقع",
    "Overview|Achievements|Media library|Team|Events|Partners|Contributions|Applications|Messages|Site feedback",
  ],
  events_editor: [
    "لجنة الفعاليات",
    "Events committee",
    "الفعاليات|المساهمات|أعضاء لجنة الأنشطة|إنجازات النادي|صور الفعاليات",
    "Events|Contributions|Activities members|Achievements|Event media",
  ],
  communications_editor: [
    "العلاقات العامة والإعلام",
    "Public relations and media",
    "الأخبار|الشراكات|أعضاء العلاقات العامة والإعلام|إنجازات النادي|مكتبة الصور",
    "News|Partnerships|Communications members|Achievements|Media library",
  ],
  partnerships_editor: [
    "لوحة لجنة الشراكات",
    "Partnerships committee",
    "الشراكات|إنجازات النادي|صور الشراكات",
    "Partnerships|Achievements|Partnership media",
  ],
  media_editor: ["لوحة لجنة الإعلام", "Media committee", "الأخبار", "News"],
};

for (const [role, [title, label, arabic, english]] of Object.entries(names)) {
  test(role + " keeps its Arabic title, English label and tab names", () => {
    const config = adminSections(role);
    assert.equal(config.title[0], title);
    assert.equal(config.label[1], label);
    assert.equal(config.tabs.map(([, name]) => name[0]).join("|"), arabic);
    assert.equal(config.tabs.map(([, name]) => name[1]).join("|"), english);
  });
}

test("unknown and inherited names grant no workspace", () => {
  for (const role of ["", "guest", "__proto__", "constructor"])
    assert.equal(adminSections(role), null);
});
