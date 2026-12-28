import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { applicationRecord, forMember, planApplications } from "../src/lib/club/form-responses.ts";
import { planImport } from "../src/lib/club/member-update.ts";
import { joinAnswers, joinQuestionId } from "../src/lib/club/join-form.ts";
import { migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase, one } from "./helpers/supabase-fake.mjs";

const admin = "00000000-0000-4000-8000-000000000001";
const q = (field, kind) => ({ id: joinQuestionId(field), kind, label: field });
const questions = [
  q("committee", "multiple_choice"),
  q("fullName", "short_text"),
  q("studentId", "student_id"),
  q("whatsapp", "phone"),
  q("email", "email"),
  q("major", "multiple_choice"),
  q("skillList", "checkboxes"),
  q("roles", "checkboxes"),
];
const answers = (extra = {}) =>
  joinAnswers({
    committee: "media",
    fullName: "سارة أحمد",
    studentId: "220230001",
    whatsapp: "+970599000001",
    email: "sara@smail.ucas.edu.ps",
    major: "تكنولوجيا الوسائط المتعددة",
    skillList: ["التصميم", "التصوير"],
    roles: ["المونتاج"],
    ...extra,
  });
const response = (id, extra, status = "new") => ({ id, answers: answers(extra), status });

let db;
const state = async () => {
  const rows = async (sql) => (await db.query(sql)).rows;
  return {
    members: await rows("select * from club_members"),
    private: await rows("select * from club_member_private"),
    roles: await rows(
      "select member_id, committee, position from club_member_history where kind='role' and to_date is null",
    ),
    skills: await rows("select id, name, name_en from club_skills"),
    levels: await rows("select * from club_member_skills"),
  };
};
const accept = async (responses) => {
  const plan = planApplications(responses, questions, await state(), { role: "super_admin" });
  await actAs(db, admin);
  try {
    await db.query("select public.club_import_members($1::jsonb)", [JSON.stringify(plan.patches)]);
  } finally {
    await db.exec("reset role");
  }
  return plan;
};
const count = async (table) => Number((await one(db, `select count(*) from ${table}`)).count);

before(async () => {
  db = new PGlite();
  await fakeSupabase(db);
  await migrate(db);
  await db.query("insert into auth.users values($1,$2)", [admin, "a@example.invalid"]);
  await db.query("insert into club_admins values($1,$2,$3,$4)", [
    admin,
    "super_admin",
    "a@example.invalid",
    "super_admin",
  ]);
});
after(async () => db?.close());

test("an application maps to one import row; an unlisted skill is set aside", () => {
  const empty = { members: [], skills: [{ id: "s", name: "التصميم", name_en: "Design" }] };
  const { record, unknownSkills } = applicationRecord(questions, answers(), empty);
  assert.equal(record.name_ar, "سارة أحمد");
  assert.equal(record.name_en, undefined);
  assert.equal(record.committee, "media");
  assert.equal(record.major, "تكنولوجيا الوسائط المتعددة");
  assert.equal(record.skills, "التصميم");
  assert.deepEqual(unknownSkills, ["التصوير"]);
  const variant = { skills: [{ id: "v", name: "تصميم", name_en: "Design" }] };
  assert.equal(applicationRecord(questions, answers(), variant).record.skills, "تصميم");
  const english = applicationRecord(questions, answers({ fullName: "Sara Ahmad" }), empty);
  assert.equal(english.record.name_en, "Sara Ahmad");
});

test("accepting creates one member with the Committee row and skills, once", async () => {
  const first = await accept([response("1")]);
  assert.equal(first.accept.length, 1);
  assert.match(first.patches[0].joined_on, /^\d{4}-\d\d-\d\d$/);
  const again = await accept([response("1")]);
  assert.deepEqual([again.patches.length, again.accept, again.held.length], [0, ["1"], 0]);
  assert.equal(await count("club_members"), 1);
  assert.equal(await count("club_member_skills"), 2);
  assert.equal(await count("club_member_history where to_date is null and committee='media'"), 1);
});

test("an application never replaces what an existing member has stored", async () => {
  await db.query(
    "update club_members set member_status='alumni', email=null where student_id='220230001'",
  );
  const applied = applicationRecord(
    questions,
    answers({ fullName: "Someone Else", committee: "activities", whatsapp: "+970599000002" }),
    await state(),
  ).record;
  const { record, kept } = forMember({ ...applied, name_ar: "اسم آخر" }, await state());
  assert.deepEqual(
    kept.map((k) => k.field),
    ["name_ar", "whatsapp", "committee"],
  );
  assert.deepEqual(
    [record.status, record.joined_on, record.name_ar, record.whatsapp, record.committee],
    [undefined, undefined, undefined, undefined, undefined],
  );
  assert.equal(record.name_en, "Someone Else");
  assert.equal(record.email, "sara@smail.ucas.edu.ps");
  const fresh = forMember({ ...applied, student_id: "220230009" }, await state()).record;
  assert.deepEqual([fresh.status, fresh.committee], ["active", "activities"]);
  await db.query(
    "update club_members set member_status='active', email=$1 where student_id='220230001'",
    ["sara@smail.ucas.edu.ps"],
  );
});

test("a chosen committee moves an alumni member and touches nothing else", async () => {
  await db.query("update club_members set member_status='alumni' where student_id='220230001'");
  const stored = async () => [
    await one(db, "select title, email, member_status from club_members"),
    await one(db, "select whatsapp from club_member_private"),
  ];
  const before = await stored();
  const current = await state();
  const { record } = forMember(
    applicationRecord(
      questions,
      answers({ fullName: "اسم آخر", email: "x@example.invalid", whatsapp: "+970599000002" }),
      current,
    ).record,
    current,
  );
  const [row] = planImport([{ ...record, committee: "activities" }], current, {
    role: "super_admin",
  });
  await actAs(db, admin);
  try {
    await db.query("select public.club_import_members($1::jsonb)", [JSON.stringify([row.patch])]);
  } finally {
    await db.exec("reset role");
  }
  assert.equal(
    await count("club_member_history where to_date is null and committee='activities'"),
    1,
  );
  assert.deepEqual(await stored(), before);
  await db.query("update club_members set member_status='active', committee='media'");
});

test("a mismatched name alone holds a response in bulk", async () => {
  const plan = planApplications(
    [response("4", { fullName: "اسم آخر" })],
    questions,
    await state(),
    { role: "super_admin" },
  );
  assert.deepEqual([plan.accept, plan.held.length], [[], 1]);
});

test("an existing member is held for review in bulk, and skipped if already accepted", async () => {
  const plan = planApplications(
    [response("2", { committee: "activities" }), response("3", {}, "accepted")],
    questions,
    await state(),
    { role: "super_admin" },
  );
  assert.deepEqual([plan.patches, plan.accept, plan.held], [[], [], ["سارة أحمد"]]);
});
