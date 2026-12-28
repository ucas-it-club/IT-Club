import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { importSql, readSheets } from "../scripts/import-sheets.mjs";
import { migrate } from "./helpers/migrations.mjs";
import { fakeSupabase, one } from "./helpers/supabase-fake.mjs";

const event = "10000000-0000-4000-8000-000000000001";
const gone = "10000000-0000-4000-8000-000000000009";
const request = (n) => `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const csv = (...rows) =>
  rows.map((row) => row.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\r\n");

const current = [
  ..."معرّف الطلب|التاريخ|اللجنة|الاسم الكامل|الرقم الجامعي|الواتساب|البريد الإلكتروني".split("|"),
  ..."التخصص|السنة الدراسية|لماذا الانضمام|المساهمة|المهارات|المجالات|الخبرة|رابط الأعمال".split(
    "|",
  ),
  ..."القيادة|سبق المشاركة التطوعية|الالتزام الأسبوعي|الساعات الأسبوعية".split("|"),
];
const legacy = [
  ..."معرّف الطلب|التاريخ|اللجنة|الاسم الكامل|الرقم الجامعي|الواتساب|البريد الإلكتروني".split("|"),
  ..."لماذا الانضمام|المهارات|المجالات|الخبرة|رابط الأعمال|القيادة|التعهد".split("|"),
  ..."التخصص والسنة الدراسية|مساهمة المتقدم".split("|"),
];
const major = "تكنولوجيا الوسائط المتعددة";
const open = "لا أمتلك تفضيلًا محددًا، ومستعد للتعلم والعمل في مجالات مختلفة.";
const applicant = (n, student, role = open) => [
  ...[request(n), "2026-11-01 10:30", "الأنشطة", "طالب '$import$ \\ تجريبي", student],
  ...["+970599000000", "t@smail.ucas.edu.ps", major, "2", "سبب", "مساهمة", "مهارة"],
  ...[`تنظيم الورش والفعاليات.، ${role}`, "", "", "", "لا", "أستطيع الالتزام بشكل كامل"],
  "2to4",
];
const eventHeader =
  "معرّف الطلب|التاريخ|معرّف الفعالية|اسم الفعالية|الاسم الكامل|مقدمة الهاتف|رقم الهاتف|الالتزام بالحضور".split(
    "|",
  );
const signup = (n, id = event) => [
  ...[request(n), "2026-11-02T08:00:00.000Z", id, "ورشة", "زائر", "970", "0599111222", "نعم"],
];

const files = [
  {
    name: "activities.csv",
    text: csv(current, applicant(1, "120230001"), applicant(1, "120230001")),
  },
  {
    name: "old.csv",
    text: csv(legacy, [
      ...[request(2), "2026-10-01T09:00:00Z", "media", "قديم", "120230001", "970599000001"],
      ...[
        "o@smail.ucas.edu.ps",
        "سبب",
        "مهارة",
        "المونتاج",
        "",
        "",
        "",
        "نعم",
        `${major} - 3`,
        "مساهمة قديمة",
      ],
    ]),
  },
  { name: "event.csv", text: csv(eventHeader, signup(3), signup(4)) },
];

let db;
const count = async () => (await one(db, "select count(*)::int n from club_form_responses")).n;
const run = async (input, options) =>
  (await db.exec(importSql(readSheets(input), options))).at(-1).rows[0].report;
const answers = async (n) =>
  (await one(db, "select answers from club_form_responses where id = $1", [request(n)])).answers;
const q = (n) => `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

before(async () => {
  db = new PGlite();
  await fakeSupabase(db, { serviceRole: true });
  await migrate(db);
  const admin = "00000000-0000-4000-8000-000000000001";
  await db.query("insert into auth.users(id) values($1)", [admin]);
  await db.query("insert into club_admins values($1,'Owner','o@example.invalid','super_admin')", [
    admin,
  ]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [admin]);
  await db.query(
    `insert into club_events(id,title_en,description_en,date,status,registration_enabled,
       registration_name_enabled,registration_phone_enabled,registration_attendance_enabled)
     values($1,'Git','About','2020-01-01','past',false,false,true,false)`,
    [event],
  );
  await db.exec("select set_config('request.jwt.claim.sub','',false)");
});
after(() => db.close());

test("a dry run reports each sheet and saves nothing", async () => {
  const report = await run(files);
  assert.match(report, /^DRY RUN, nothing was saved\./);
  assert.match(report, /activities\.csv: 2 rows = 1 new \+ 0 already .* \+ 1 repeated/);
  assert.match(report, /event\.csv: 2 rows = 2 new/);
  assert.equal(await count(), 0);
  assert.equal((await one(db, "select form_slug from club_events")).form_slug, null);
});

test("applying imports every row once, however often it runs", async () => {
  await run(files, { apply: true });
  await db.exec("update club_form_responses set status = 'accepted'");
  await run(files, { apply: true });
  assert.equal(await count(), 4);
  assert.equal(
    (await one(db, "select count(*)::int n from club_form_responses where status = 'accepted'")).n,
    4,
  );
});

test("committee rows keep their answers in current and legacy layouts", async () => {
  const first = await answers(1);
  assert.equal(first[q(2)], "طالب '$import$ \\ تجريبي");
  assert.deepEqual(first[q(14)], ["تنظيم الورش والفعاليات.", open]);
  assert.equal(first[q(17)], "أستطيع الالتزام بشكل كامل.");
  assert.equal(first[q(18)], "من ساعتين إلى 4 ساعات.");
  const old = await answers(2);
  assert.deepEqual(
    [old[q(1)], old[q(4)], old[q(6)], old[q(7)]],
    ["الإعلام", "+970599000001", major, "3"],
  );
  const at = await one(db, "select created_at from club_form_responses where id = $1", [
    request(1),
  ]);
  assert.equal(new Date(at.created_at).toISOString(), "2026-11-01T08:30:00.000Z");
});

test("event rows need no student ID and lose no column the form stopped asking", async () => {
  const { rows } = await db.query(
    `select q.kind, r.answers->q.id::text value from club_form_responses r
     join club_form_questions q on q.form_id = r.form_id where r.id = $1`,
    [request(3)],
  );
  const got = Object.fromEntries(rows.map((row) => [row.kind, row.value]));
  assert.deepEqual(got, {
    student_id: null,
    phone: "+970599111222",
    short_text: "زائر",
    checkboxes: ["ألتزم بالحضور في موعد الفعالية"],
  });
});

test("a sign-up never lands under another question of the same kind", async () => {
  await db.exec(
    "update club_form_questions set label = 'مقاس القميص' where kind = 'short_text' and form_id in (select id from club_forms where kind = 'event')",
  );
  await run([{ name: "more.csv", text: csv(eventHeader, signup(8)) }], { apply: true });
  const { rows } = await db.query(
    `select q.label from club_form_responses r join club_form_questions q
     on q.form_id = r.form_id and r.answers->q.id::text = '"زائر"' where r.id = $1`,
    [request(8)],
  );
  assert.deepEqual(rows, [{ label: "الاسم الكامل" }]);
});

test("a legacy contribution and a foreign number are kept", async () => {
  assert.equal((await answers(2))[q(11)], "مساهمة قديمة");
  const row = applicant(9, "120230009");
  row[5] = "201000000000";
  const { rows } = readSheets([{ name: "a.csv", text: csv(current, row) }]);
  assert.equal(rows[0].answers[q(4)], "+201000000000");
});

test("a date that does not exist is refused by row", () => {
  const row = signup(10);
  row[1] = "2026-02-31 10:00";
  const { errors } = readSheets([{ name: "d.csv", text: csv(eventHeader, row) }]);
  assert.match(errors.join(), /d\.csv row 2.*date/);
});

test("data under an extra column is refused, an empty extra column is not", () => {
  const header = [...eventHeader, "ملاحظات"];
  const read = (note) =>
    readSheets([{ name: "n.csv", text: csv(header, [...signup(11), note]) }]).errors;
  assert.deepEqual(read(""), []);
  assert.match(read("سري").join(), /n\.csv row 2.*column 9/);
  assert.doesNotMatch(read("سري").join(), /سري/);
});

test("an event phone without a country code is refused", () => {
  const row = signup(12);
  row[5] = "";
  const { errors } = readSheets([{ name: "p.csv", text: csv(eventHeader, row) }]);
  assert.match(errors.join(), /p\.csv row 2.*country code/);
});

test("a sheet of a deleted event stops the whole import", async () => {
  const before = await count();
  assert.match(
    await run([{ name: "gone.csv", text: csv(eventHeader, signup(5, gone)) }], { apply: true }),
    /^Nothing was imported\. .*deleted events.*gone\.csv/,
  );
  assert.equal(await count(), before);
});

test("old local mobiles get the +970 code, other numbers are left alone", () => {
  const read = (number) => {
    const row = applicant(13, "120230013");
    row[5] = number;
    return readSheets([{ name: "m.csv", text: csv(current, row) }]).rows[0].answers[q(4)];
  };
  assert.equal(read("0599111222"), "+970599111222");
  assert.equal(read("599111222"), "+970599111222");
  assert.equal(read("0561111222"), "+970561111222");
  assert.equal(read("970599111222"), "+970599111222");
  assert.equal(read("+972599111222"), "+972599111222");
  assert.equal(read("0211111111"), "0211111111");
});

test("unknown headers and rows without an id are refused", () => {
  const { errors } = readSheets([
    { name: "contact.csv", text: csv(["معرّف الطلب", "الرسالة"], [request(6), "x"]) },
    { name: "hand.csv", text: csv(eventHeader, ["", ...signup(7).slice(1)]) },
  ]);
  assert.equal(errors.length, 2);
});

test("the command writes SQL only when every row is readable", () => {
  const folder = mkdtempSync(join(tmpdir(), "import-"));
  try {
    writeFileSync(join(folder, "event.csv"), String.fromCharCode(65279) + files[2].text);
    assert.match(
      execFileSync("node", ["scripts/import-sheets.mjs", folder], { encoding: "utf8" }),
      /DRY RUN/,
    );
    writeFileSync(join(folder, "bad.csv"), "a,b\r\n1,2");
    const failed = spawnSync("node", ["scripts/import-sheets.mjs", folder], { encoding: "utf8" });
    assert.deepEqual([failed.status, failed.stdout], [1, ""]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
