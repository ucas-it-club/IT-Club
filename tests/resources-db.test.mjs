import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase, one } from "./helpers/supabase-fake.mjs";
import { after, before, beforeEach, test } from "node:test";

let db;
const uid = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const editors = { super_admin: uid(1), editor: uid(2) };
const others = {
  events_editor: uid(3),
  communications_editor: uid(4),
  media_editor: uid(5),
  partnerships_editor: uid(6),
};

const base = {
  title: "خارطة طريق",
  url: "https://roadmap.sh/frontend",
  track: "web",
  type: "roadmap",
  level: "beginner",
  content_language: "en",
  cost: "free",
  status: "published",
};

const insert = (values) =>
  db.query(
    `insert into club_resources(${Object.keys(values)}) values(${Object.keys(values).map((_, i) => `$${i + 1}`)}) returning id`,
    Object.values(values),
  );

const titles = async () =>
  (await db.query("select title from club_resources order by title")).rows.map((r) => r.title);

before(async () => {
  db = new PGlite();
  await fakeSupabase(db);
  await migrate(db);
  for (const [role, id] of Object.entries({ ...editors, ...others })) {
    await db.query("insert into auth.users values($1,$2)", [id, `${role}@example.invalid`]);
    await db.query("insert into club_admins values($1,$2,$3,$4)", [
      id,
      role,
      `${role}@example.invalid`,
      role,
    ]);
  }
});
after(async () => db?.close());
beforeEach(async () => {
  await db.exec("reset role; delete from club_resources");
  await insert({ ...base, title: "منشور" });
  await insert({ ...base, title: "مسودة", status: "draft" });
});

test("editors create, edit and delete resources, and the edit is signed", async () => {
  for (const [role, id] of Object.entries(editors)) {
    await actAs(db, id);
    assert.ok((await titles()).includes("مسودة"), role);
    const { id: created } = (await insert({ ...base, title: role })).rows[0];
    await db.query("update club_resources set title_en='Edited' where id=$1", [created]);
    const row = await one(db, "select title_en,updated_by from club_resources where id=$1", [
      created,
    ]);
    assert.deepEqual(row, { title_en: "Edited", updated_by: id }, role);
    assert.equal(
      (await db.query("delete from club_resources where id=$1 returning id", [created])).rows
        .length,
      1,
      role,
    );
  }
});

test("visitors and other roles read only published resources and change nothing", async () => {
  for (const [role, id] of Object.entries({ visitor: null, ...others })) {
    await actAs(db, id);
    assert.deepEqual(await titles(), ["منشور"], role);
    await assert.rejects(insert(base), /permission denied|row-level security/, role);
    for (const sql of ["update club_resources set title='x y'", "delete from club_resources"]) {
      const changed = await db.query(`${sql} returning id`).then(
        (result) => result.rows.length,
        (error) => {
          assert.match(error.message, /permission denied/, role);
          return 0;
        },
      );
      assert.equal(changed, 0, role);
    }
  }
});

test("one language is enough for the title, and the description is optional", async () => {
  const { title, ...untitled } = base;
  await insert({ ...untitled, title_en: "Frontend roadmap" });
  await insert({ ...base, description_en: "Why it helps" });
  await assert.rejects(insert(untitled), /club_resources_title_one/);
});

test("bad links and unknown values are refused", async () => {
  for (const bad of [
    { url: "http://example.org" },
    { url: "javascript:alert(1)" },
    { track: "cooking" },
    { type: "practice" },
    { level: "expert" },
    { content_language: "fr" },
    { cost: "paid" },
    { status: "hidden" },
    { display_order: 0 },
    { title: "x" },
    { description: "x".repeat(301) },
  ])
    await assert.rejects(insert({ ...base, ...bad }), /check constraint/, JSON.stringify(bad));
});
