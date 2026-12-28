import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { after, test } from "node:test";
import { close, load } from "./helpers/render.mjs";

after(close);

const member = (id, extra) => ({
  id,
  student_id: null,
  email: null,
  committee: "media",
  is_founder: false,
  title: "عضو",
  title_en: "Member",
  major: "Web",
  ...extra,
});
const current = {
  members: [
    member("plain", { student_id: "120230001", email: "Plain@example.org" }),
    member("head", { student_id: "120230002", committee: "administrative", is_founder: true }),
    member("noid", { email: "noid@example.org" }),
  ],
  private: [{ member_id: "plain", whatsapp: "+970599000001", shirt_size: "L" }],
  roles: [
    { member_id: "plain", committee: "media", position: "member" },
    { member_id: "head", committee: "media", position: "head" },
  ],
  skills: [{ id: "s1", name: "تصميم", name_en: "Design" }],
  levels: [{ member_id: "plain", skill_id: "s1", level: "good" }],
};
const plan = async (csv, role = "super_admin") => {
  const { parseUpdateCsv, planImport } = await load("/src/lib/club/member-update.ts");
  return planImport(parseUpdateCsv(csv).records, current, { role });
};
const statuses = (rows) => rows.map((row) => row.status);

test("only filled cells that differ are changes", async () => {
  const [same, changed] = await plan(
    "student_id,name_en,major,email,committee,skills,whatsapp\n" +
      "120230001,,,plain@EXAMPLE.org,Media,Design,\n" +
      "120230002,New name,,,media,,",
  );
  assert.equal(same.status, "same");
  assert.equal(changed.status, "update");
  assert.deepEqual(changed.changes, [{ field: "name_en", from: "Member", to: "New name" }]);
  assert.deepEqual(changed.patch, { id: "head", student_id: "120230002", title_en: "New name" });
});

test("a committee alone moves a plain member but never demotes a head", async () => {
  const [moved, head] = await plan(
    "student_id,committee\n120230001,activities\n120230002,activities",
  );
  assert.deepEqual(
    [moved.patch.position, moved.patch.position_committee],
    ["member", "activities"],
  );
  assert.equal(head.status, "rejected");
  assert.deepEqual([moved.patch.from_position, moved.patch.from_committee], ["member", "media"]);
  const [named] = await plan("student_id,committee,position\n120230002,activities,head");
  assert.deepEqual([named.patch.position, named.patch.position_committee], ["head", "activities"]);
});

test("a position change keeps a typed title in the file and shows one it replaces", async () => {
  const titled = {
    ...current,
    members: [member("plain", { student_id: "120230001", role_en: "Designer" })],
  };
  const { parseUpdateCsv, planImport } = await load("/src/lib/club/member-update.ts");
  const run = (csv) => planImport(parseUpdateCsv(csv).records, titled, { role: "super_admin" })[0];
  const kept = run("student_id,committee,role_en\n120230001,activities,Designer");
  assert.equal(kept.patch.role_en, "Designer");
  assert.equal(
    run("student_id,committee,role_ar,role_en\n120230001,activities,x,y").replacesTitle,
    false,
  );
  const replaced = run("student_id,committee\n120230001,activities");
  assert.deepEqual(
    replaced.changes.find((change) => change.field === "role_en"),
    { field: "role_en", from: "Designer", to: "—" },
  );
});

test("a skill listed twice rejects the row", async () => {
  const [row] = await plan("student_id,skills\n120230001,Design:good;تصميم:expert");
  assert.equal(row.status, "rejected");
});

test("missing or repeated IDs, another member's email and bad values are rejected", async () => {
  const rows = await plan(
    "student_id,name_en,committee,email,joined_on\n" +
      ",No Id,media,,\n" +
      "120230009,Copy,media,noid@example.org,\n" +
      "120230001,,,,2026-02-30\n" +
      "120230003,Ok,media,,\n" +
      "120230003,Again,media,,\n" +
      "120230004,,,,",
  );
  assert.deepEqual(statuses(rows), [
    "rejected",
    "rejected",
    "rejected",
    "new",
    "rejected",
    "rejected",
  ]);
});

test("a scoped editor cannot touch Board members or the private columns", async () => {
  const csv = "student_id,major,whatsapp\n120230001,IT,+970599000009\n120230002,IT,";
  assert.deepEqual(statuses(await plan(csv, "events_editor")), ["rejected", "rejected"]);
  const [own, board] = await plan(csv, "communications_editor");
  assert.deepEqual(own.patch, { id: "plain", student_id: "120230001", major: "IT" });
  assert.equal(board.status, "rejected");
});

test("a row with the wrong number of cells is rejected, broken quotes stop the file", async () => {
  const { parseUpdateCsv } = await load("/src/lib/club/member-update.ts");
  const rows = await plan(
    "student_id,major,email\n120230001,IT\n\n120230002,IT,,extra\n120230003,IT,",
  );
  assert.deepEqual(statuses(rows).slice(0, 2), ["rejected", "rejected"]);
  assert.equal(rows[2].errors.length, 2);
  assert.ok(!rows[2].errors.some(([, en]) => en.includes("number of cells")));
  assert.equal(parseUpdateCsv('student_id,major\n120230001,"IT\n120230002,x').brokenQuotes, true);
  assert.equal(parseUpdateCsv('student_id,major\n120230001,"IT"x').brokenQuotes, true);
  assert.equal(parseUpdateCsv('student_id,major\n120230001,"a ""b"", c"').brokenQuotes, false);
});

test("an .xlsx sheet plans the same as its CSV, without mangling cells", async () => {
  const { readSheet } = await import("read-excel-file/node");
  const { parseUpdateSheet, planImport } = await load("/src/lib/club/member-update.ts");
  const sheet = await readSheet(new URL("./fixtures/members.xlsx", import.meta.url).pathname);
  const rows = planImport(parseUpdateSheet(sheet).records, current, { role: "super_admin" });
  assert.deepEqual(
    rows,
    await plan(
      "student_id,name_en,committee,joined_on,whatsapp,bio_en,skills,graduation_year\n" +
        '120230001,,,2026-12-26,+970599000009,"Line one\nLine, two; three",Design:good;,\n' +
        "\n" +
        "120230003,Fresh,media,,0599000002,,,2027",
    ),
  );
  assert.deepEqual(statuses(rows), ["update", "new"]);
  assert.equal(rows[0].patch.whatsapp, "+970599000009");
  assert.equal(rows[1].patch.whatsapp, "0599000002");
});

test("the preview lists new members, changed fields and rejected rows", async () => {
  const { ImportPreview } = await load("/src/components/club/admin/MemberImport.tsx");
  const rows = await plan(
    "student_id,name_en,committee\n120230003,Fresh,media\n120230001,Renamed,\n5,Bad,media",
  );
  const html = renderToStaticMarkup(createElement(ImportPreview, { ar: false, rows }));
  for (const part of ["1 new, 1 changed, 0 unchanged, 1 rejected", "Fresh", "Renamed", "name_en"])
    assert.ok(html.includes(part), part);
});
