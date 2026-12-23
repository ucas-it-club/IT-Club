import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { migrate } from "./helpers/migrations.mjs";
import { fakeSupabase } from "./helpers/supabase-fake.mjs";

let db;
const pairs = {
  club_members: ["title", "description"],
  club_news: ["title", "description"],
  club_events: ["title", "description", "event_type"],
  club_partners: ["title", "description"],
  club_achievements: ["title", "summary"],
  club_skills: ["name"],
  club_resources: ["title"],
};

before(async () => {
  db = new PGlite();
  await fakeSupabase(db);
  await migrate(db);
});
after(async () => db?.close());

test("a pair with only blank characters is refused in every table", async () => {
  for (const [table, keys] of Object.entries(pairs))
    for (const key of keys) {
      const { rows } = await db.query(
        "select pg_get_constraintdef(oid) as rule from pg_constraint where conname=$1",
        [`${table}_${key}_one`],
      );
      assert.equal(rows.length, 1, `${table}.${key}`);
      const allows = async (ar, en) =>
        (
          await db.query(
            `select ${rows[0].rule.replace(/^CHECK /, "")} as ok from (select $1::text as ${key}, $2::text as ${key}_en) v`,
            [ar, en],
          )
        ).rows[0].ok;
      for (const blank of ["", "   ", "\t\n\t", "\xa0\xa0"]) {
        assert.equal(await allows(blank, blank), false, table);
        assert.equal(await allows(blank, null), false, table);
      }
      assert.equal(await allows("نص", null), true, table);
      assert.equal(await allows(null, "Text"), true, table);
    }
});
