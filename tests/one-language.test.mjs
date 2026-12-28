import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { applyMigration, migrate } from "./helpers/migrations.mjs";
import { fakeSupabase } from "./helpers/supabase-fake.mjs";

let db, existing;
const owner = "00000000-0000-4000-8000-000000000001";

const tables = {
  club_members: [{ committee: "media", is_founder: false }, ["title", "description"]],
  club_news: [{ date: "2026-12-01" }, ["title", "description"]],
  club_events: [{ date: "2026-12-01", status: "upcoming" }, ["title", "description"]],
  club_partners: [{}, ["title", "description"]],
  club_achievements: [
    {
      type: "project",
      committee: "club",
      date: "2026-12-01",
      participants: "",
      participants_en: "",
      status: "draft",
      requirements: "{}",
      requirements_en: "{}",
    },
    ["title", "summary"],
  ],
  club_skills: [{ created_at: "2026-12-01" }, ["name"]],
};

const insert = (table, values) =>
  db.query(
    `insert into ${table}(${Object.keys(values)}) values(${Object.keys(values).map((_, i) => `$${i + 1}`)}) returning *`,
    Object.values(values),
  );

const row = (table, side) => {
  const [rest, pairs] = tables[table];
  const values = { ...rest };
  for (const key of pairs) {
    if (side !== "en") values[key] = "نص عربي";
    if (side !== "ar") values[`${key}_en`] = "English text";
  }
  return values;
};

before(async () => {
  db = new PGlite();
  await fakeSupabase(db);
  await migrate(db, { before: "one_language" });
  await db.query("insert into auth.users values($1,'o@example.invalid')", [owner]);
  await db.query("insert into club_admins values($1,'owner','o@example.invalid','super_admin')", [
    owner,
  ]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
  for (const table of Object.keys(tables)) await insert(table, row(table));
  existing = await snapshot();
  await applyMigration(db, "one_language");
});
after(async () => db?.close());

async function snapshot() {
  const all = {};
  for (const table of Object.keys(tables))
    all[table] = (await db.query(`select * from ${table} order by id`)).rows;
  return all;
}

test("existing rows are unchanged", async () => {
  assert.deepEqual(await snapshot(), existing);
});

for (const [table, [, pairs]] of Object.entries(tables)) {
  test(`${table} accepts either language and refuses neither`, async () => {
    await insert(table, row(table, "ar"));
    await insert(table, row(table, "en"));
    for (const key of pairs) {
      const { [key]: _a, [`${key}_en`]: _e, ...neither } = row(table);
      await assert.rejects(insert(table, neither), /check constraint/);
      await assert.rejects(insert(table, { ...row(table), [key]: "" }), /check constraint/);
    }
  });
}

test("an event's type needs one language, and still comes with its time and duration", async () => {
  const timed = { ...row("club_events"), event_time: "10:00", duration_minutes: 60 };
  await insert("club_events", { ...timed, event_type: "ورشة" });
  await insert("club_events", { ...timed, event_type_en: "Workshop" });
  await assert.rejects(insert("club_events", timed), /club_events_details/);
  await assert.rejects(
    insert("club_events", { ...row("club_events"), event_type: "ورشة" }),
    /club_events_details/,
  );
});

test("the member import takes a row with one name", async () => {
  await db.query("select club_import_members($1)", [
    JSON.stringify([
      { title: "سارة", title_en: "", committee: "media" },
      { title: "", title_en: "Sara", committee: "media" },
    ]),
  ]);
  const { rows } = await db.query(
    "select title, title_en from club_members where student_id is null and (title='سارة' or title_en='Sara')",
  );
  assert.equal(rows.length, 2);
});
