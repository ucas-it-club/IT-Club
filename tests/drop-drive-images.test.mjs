import { PGlite } from "@electric-sql/pglite";
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMigration, migrate } from "./helpers/migrations.mjs";
import { fakeSupabase, one } from "./helpers/supabase-fake.mjs";

const migration = "drop_drive_images";
const link = "https://drive.google.com/thumbnail?id=abcdefghij&sz=w2000";
const tables = ["club_news", "club_events"];

async function before() {
  const db = new PGlite();
  await fakeSupabase(db);
  await migrate(db, { before: migration });
  await db.exec("set session_replication_role=replica");
  await db.exec(`insert into club_news(title,title_en,description,description_en,date)
      values('خبر','News','وصف','Description','2026-11-10');
    insert into club_events(title,title_en,description,description_en,date,status,drive_image_urls)
      values('فعالية','Event','وصف','Description','2026-11-10','past','{}')`);
  await db.exec("set session_replication_role=origin");
  return db;
}

const driveColumns = async (db) =>
  (
    await one(
      db,
      "select count(*)::int as n from information_schema.columns where column_name='drive_image_urls'",
    )
  ).n;

for (const table of tables)
  test(`a Drive link with no stored image in ${table} stops the drop`, async () => {
    const db = await before();
    await db.exec("set session_replication_role=replica");
    await db.query(`update ${table} set drive_image_urls=array[$1]`, [link]);
    await db.exec("set session_replication_role=origin");
    await assert.rejects(() => applyMigration(db, migration), new RegExp(table));
    await db.exec("rollback");
    assert.equal(await driveColumns(db), 2);
  });

test("a link already replaced by a stored image does not stop the drop", async () => {
  const db = await before();
  await db.exec("set session_replication_role=replica");
  await db.query(
    "update club_news set drive_image_urls=array[$1], images=array['https://example.com/a.webp']",
    [link],
  );
  await db.exec("set session_replication_role=origin");
  await applyMigration(db, migration);
  assert.equal(await driveColumns(db), 0);
});

test("with no links left, the columns and every trace of Drive go", async () => {
  const db = await before();
  await applyMigration(db, migration);
  assert.equal(await driveColumns(db), 0);
  const leftovers = await db.query(
    `select proname as name from pg_proc where proname || prosrc ~* 'drive_?image|drive_url'
     union all select viewname from pg_views where definition ~* 'drive_?image'`,
  );
  assert.deepEqual(leftovers.rows, []);
});
