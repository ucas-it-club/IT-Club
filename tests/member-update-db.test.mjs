import { PGlite } from "@electric-sql/pglite";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase, one } from "./helpers/supabase-fake.mjs";

const admin = "00000000-0000-4000-8000-000000000001";
const events = "00000000-0000-4000-8000-000000000004";
let db, skill, other;

const save = async (rows, user = admin) => {
  await actAs(db, user);
  try {
    await db.query("select public.club_import_members($1::jsonb)", [JSON.stringify(rows)]);
  } finally {
    await db.exec("reset role");
  }
};
const find = (sid) => one(db, "select * from club_members where student_id=$1", [sid]);
const history = async (sid) =>
  (
    await db.query(
      `select h.committee, h.position, h.to_date is null as open from club_member_history h
       join club_members m on m.id = h.member_id where m.student_id=$1 order by open`,
      [sid],
    )
  ).rows;

before(async () => {
  db = new PGlite();
  await fakeSupabase(db);
  await migrate(db);
  for (const [role, id] of [
    ["super_admin", admin],
    ["events_editor", events],
  ]) {
    await db.query("insert into auth.users values($1,$2)", [id, `${id}@example.invalid`]);
    await db.query("insert into club_admins values($1,$2,$3,$4)", [
      id,
      role,
      `${id}@example.invalid`,
      role,
    ]);
  }
  const skills = await db.query(
    "insert into club_skills(name,name_en) values('تصميم','Design'),('تصوير','Photo') returning id",
  );
  [skill, other] = skills.rows.map((row) => row.id);
});
after(async () => db?.close());

test("new members get their history, private details and skills", async () => {
  await save([
    {
      student_id: "120230001",
      title_en: "Head",
      committee: "media",
      position: "head",
      position_committee: "media",
      major: "Web",
      whatsapp: "+970599000001",
      shirt_size: "L",
      skills: [{ skill_id: skill, level: "good" }],
    },
    {
      student_id: "120230002",
      title_en: "President",
      committee: null,
      position: "president",
      position_committee: null,
    },
    { student_id: "120230003", title_en: "Plain", committee: "media" },
  ]);
  assert.deepEqual(await history("120230001"), [
    { committee: "media", position: "head", open: true },
  ]);
  assert.equal((await find("120230001")).committee, "administrative");
  assert.equal((await find("120230002")).role_en, "Club president");
  assert.deepEqual(await history("120230003"), [
    { committee: "media", position: "member", open: true },
  ]);
});

test("a patch changes only what it holds", async () => {
  const was = await find("120230001");
  await save([
    {
      id: was.id,
      student_id: "120230001",
      title: "رئيس",
      major: "",
      shirt_size: "M",
      skills: [{ skill_id: other, level: "basic" }],
    },
  ]);
  const now = await find("120230001");
  assert.deepEqual(
    [now.title, now.title_en, now.major, now.role_en, now.committee],
    ["رئيس", "Head", "Web", was.role_en, "administrative"],
  );
  const details = await one(db, "select * from club_member_private where member_id=$1", [was.id]);
  assert.deepEqual([details.whatsapp, details.shirt_size], ["+970599000001", "M"]);
  const levels = await one(db, "select count(*) n from club_member_skills where member_id=$1", [
    was.id,
  ]);
  assert.equal(Number(levels.n), 2);
  assert.equal((await history("120230001")).length, 1);
});

test("a move closes the old row, and a title in the file wins", async () => {
  const { id } = await find("120230003");
  await save([
    {
      id,
      student_id: "120230003",
      from_position: "member",
      from_committee: "media",
      position: "deputy",
      position_committee: "activities",
      role_en: "Typed",
    },
  ]);
  assert.deepEqual(await history("120230003"), [
    { committee: "media", position: "member", open: false },
    { committee: "activities", position: "deputy", open: true },
  ]);
  assert.equal((await find("120230003")).role_en, "Typed");
});

test("a row outside the admin's scope saves nothing at all", async () => {
  const mine = await find("120230003");
  const board = await find("120230001");
  await assert.rejects(
    save(
      [
        { id: mine.id, student_id: "120230003", major: "Changed" },
        { id: board.id, student_id: "120230001", major: "Changed" },
      ],
      events,
    ),
    /import_member_not_updated/,
  );
  assert.equal((await find("120230003")).major, null);
});

test("a position that changed after the preview saves nothing", async () => {
  const { id } = await find("120230003");
  const stale = {
    id,
    student_id: "120230003",
    major: "Stale",
    from_position: "member",
    from_committee: "media",
    position: "head",
    position_committee: "media",
  };
  await assert.rejects(save([stale]), /import_position_changed 120230003/);
  await assert.rejects(
    save([{ ...stale, from_position: null, from_committee: null }]),
    /import_position_changed/,
  );
  assert.equal((await find("120230003")).major, null);
  assert.deepEqual((await history("120230003")).at(-1), {
    committee: "activities",
    position: "deputy",
    open: true,
  });
});

test("an ID that no longer matches, or is already taken, saves nothing", async () => {
  const { id } = await find("120230003");
  await assert.rejects(save([{ id, student_id: "120239999", major: "x1" }]), /not_updated/);
  await assert.rejects(
    save([{ student_id: "120230001", title_en: "Twice", committee: "media" }]),
    /student_id/,
  );
});
