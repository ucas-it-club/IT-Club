import { PGlite } from "@electric-sql/pglite";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { applyMigration, migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase, one } from "./helpers/supabase-fake.mjs";

const users = {
  super_admin: "00000000-0000-4000-8000-000000000001",
  communications_editor: "00000000-0000-4000-8000-000000000003",
};
const ids = {};
let db;

const add = async (name, committee, extra = {}) => {
  const row = {
    title: name,
    title_en: name,
    description: "وصف",
    description_en: "About",
    committee,
    is_founder: committee === "administrative",
    ...extra,
  };
  const keys = Object.keys(row);
  ids[name] = (
    await one(
      db,
      `insert into club_members(${keys}) values(${keys.map((_, i) => `$${i + 1}`)}) returning id`,
      Object.values(row),
    )
  ).id;
};
const member = (name) =>
  one(db, "select committee,is_founder,role,role_en from club_members where id=$1", [ids[name]]);
const open = async (name) =>
  (
    await db.query(
      `select kind,committee,position from club_member_history
       where member_id=$1 and to_date is null order by kind`,
      [ids[name]],
    )
  ).rows.map((r) => [r.kind, r.committee, r.position].join(":"));
const give = (name, position, committee = null, from = "2026-10-01") =>
  db.query(
    `insert into club_member_history(member_id,kind,committee,position,from_date)
     values($1,'role',$2,$3,$4)`,
    [ids[name], committee, position, from],
  );
const end = (name, kind = "role") =>
  db.query(
    `update club_member_history set to_date=greatest(current_date,from_date)
     where member_id=$1 and kind=$2 and to_date is null`,
    [ids[name], kind],
  );

const before97 = [
  ["vp1", "administrative", { role: "نائب رئيس النادي ", role_en: "Club vice president" }],
  ["vp2", "administrative", { role: "نائب رئيس النادي", role_en: "Club vice president" }],
  ["p1", "administrative", { role: "رئيس النادي التكنولوجي ", role_en: " President of the Club" }],
  ["p2", "administrative", { role: "رئيس النادي التكنولوجي", role_en: null }],
  ["other", "administrative", { role: "أمين الصندوق", role_en: "Treasurer" }],
  ["media", "media", { joined_on: "2025-10-01" }],
  ["dev", "development", {}],
];

before(async () => {
  db = new PGlite();
  await fakeSupabase(db);
  await migrate(db, { before: "member_history" });
  for (const [role, id] of Object.entries(users)) {
    await db.query("insert into auth.users values($1,$2)", [id, `${id}@example.invalid`]);
    await db.query("insert into club_admins values($1,$2,$3,$4)", [
      id,
      role,
      `${id}@example.invalid`,
      role,
    ]);
  }
  await actAs(db, users.super_admin);
  for (const args of before97) await add(...args);
  await db.exec("reset role");
  await applyMigration(db, "member_history");
  await actAs(db, users.super_admin);
});
after(async () => db?.close());

test("existing members are carried over and their columns are left as they were", async () => {
  assert.deepEqual(await open("vp1"), ["role::vice_president"]);
  assert.deepEqual(await open("vp2"), ["role::vice_president"]);
  assert.deepEqual(await open("p1"), ["role::president"]);
  assert.deepEqual(await open("p2"), ["role::president"]);
  assert.deepEqual(await open("other"), []);
  assert.deepEqual(await open("media"), ["role:media:member"]);
  assert.deepEqual(await open("dev"), ["development::"]);
  for (const [name, committee, columns] of before97) {
    const row = await member(name);
    assert.equal(row.committee, committee, name);
    if ("role" in columns) assert.equal(row.role, columns.role, name);
  }
  const media = await one(
    db,
    "select from_date::text as from_date from club_member_history where member_id=$1",
    [ids.media],
  );
  assert.equal(media.from_date, "2025-10-01");
});

test("a new row ends the open one and the member follows it", async () => {
  await add("sara", "media");
  assert.deepEqual(await open("sara"), ["role:media:member"]);
  await give("sara", "head", "relations", "2027-01-01");
  assert.deepEqual(await open("sara"), ["role:relations:head"]);
  assert.deepEqual(await member("sara"), {
    committee: "administrative",
    is_founder: true,
    role: "رئيس لجنة العلاقات العامة",
    role_en: "Public relations committee head",
  });
  await give("sara", "deputy", "activities", "2027-02-01");
  assert.equal((await member("sara")).committee, "activities");
  assert.equal((await member("sara")).role_en, "Activities committee deputy");
  await end("sara");
  assert.deepEqual(await member("sara"), {
    committee: null,
    is_founder: false,
    role: null,
    role_en: null,
  });
  const history = await db.query("select 1 from club_member_history where member_id=$1", [
    ids.sara,
  ]);
  assert.equal(history.rows.length, 3);
});

test("past rows and date corrections leave a typed title alone", async () => {
  await db.query(
    `insert into club_member_history(member_id,kind,committee,position,from_date,to_date)
     values($1,'role','media','member','2024-01-01','2024-06-01')`,
    [ids.p1],
  );
  await db.query(
    "update club_member_history set from_date='2025-01-01' where member_id=$1 and to_date is null",
    [ids.p1],
  );
  await db.query(
    "update club_member_history set position='deputy' where member_id=$1 and to_date is not null",
    [ids.p1],
  );
  assert.equal((await member("p1")).role_en, " President of the Club");
  await db.query(
    `insert into club_member_history(member_id,kind,committee,position,from_date,to_date)
     values($1,'role','media','member','2024-01-01','2024-06-01')`,
    [ids.other],
  );
  await db.query("update club_member_history set position='head' where member_id=$1", [ids.other]);
  assert.equal((await member("other")).committee, "administrative");
  assert.equal((await member("other")).role_en, "Treasurer");
});

test("Development team membership sits beside the Committee", async () => {
  await db.query(
    "insert into club_member_history(member_id,kind,from_date) values($1,'development','2026-10-01')",
    [ids.media],
  );
  assert.deepEqual(await open("media"), ["development::", "role:media:member"]);
  assert.equal((await member("media")).committee, "media");
});

test("rows must be shaped right", async () => {
  await assert.rejects(give("media", "president", "media"), /club_member_history_shape/);
  await assert.rejects(give("media", "deputy"), /club_member_history_shape/);
  await assert.rejects(give("media", "treasurer", "media"), /check constraint/);
  await assert.rejects(
    db.query("update club_member_history set to_date='2000-01-01' where member_id=$1", [ids.media]),
    /club_member_history_dates/,
  );
});

test("the old admin and the import still write rows", async () => {
  await add("noor", "activities");
  await db.query("update club_members set committee='media' where id=$1", [ids.noor]);
  assert.deepEqual(await open("noor"), ["role:media:member"]);
  await db.query(
    "update club_members set committee='administrative', is_founder=true where id=$1",
    [ids.noor],
  );
  assert.deepEqual(await open("noor"), []);
  await db.query("select club_import_members($1)", [
    JSON.stringify([{ title_en: "Imported", committee: "relations" }]),
  ]);
  ids.imported = (await one(db, "select id from club_members where title_en='Imported'")).id;
  assert.deepEqual(await open("imported"), ["role:relations:member"]);
});

test("a rename reaches head and deputy titles", async () => {
  await add("lina", "media");
  await give("lina", "deputy", "media", "2027-01-01");
  await db.query("update club_members set role_en='Typed' where id=$1", [ids.lina]);
  await db.query("update club_committees set name_en=name_en where id='media'");
  assert.equal((await member("lina")).role_en, "Typed");
  await db.query("update club_committees set name_en='Press' where id='media'");
  assert.equal((await member("lina")).role_en, "Press committee deputy");
});

test("a committee editor moves members inside their scope only", async () => {
  await add("scoped", "media");
  await add("outside", "activities");
  await actAs(db, users.communications_editor);
  await give("scoped", "member", "relations", "2027-01-01");
  assert.equal((await member("scoped")).committee, "relations");
  const denied = /row-level security/;
  for (const [position, committee] of [
    ["member", "activities"],
    ["head", "media"],
    ["president", null],
  ])
    await assert.rejects(give("scoped", position, committee, "2027-02-01"), denied, position);
  await assert.rejects(give("outside", "member", "media", "2027-02-01"), denied);
  await assert.rejects(end("scoped"), denied);
  assert.deepEqual(await open("scoped"), ["role:relations:member"]);
  assert.equal(
    (await db.query("update club_committees set name_en='No' returning id")).rows.length,
    0,
  );
});

test("visitors read the Committee names and no history", async () => {
  await actAs(db);
  assert.equal((await db.query("select * from club_committees")).rows.length, 3);
  await assert.rejects(db.query("select * from club_member_history"), /permission denied/);
});
