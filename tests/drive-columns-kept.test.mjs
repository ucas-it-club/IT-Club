// Until ticket/95-drop-drive-columns lands, the columns stay and the new site never writes them.
import { PGlite } from "@electric-sql/pglite";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";
import { fakeSupabase, one } from "./helpers/supabase-fake.mjs";
import { close, load } from "./helpers/render.mjs";

after(close);

const link = "https://drive.google.com/thumbnail?id=abcdefghij&sz=w2000";

test("new saves succeed beside the Drive columns, and an edit keeps stored links", async () => {
  const { articleToRow } = await load("/src/lib/club/public-api.ts");
  const db = new PGlite();
  await fakeSupabase(db);
  await migrate(db);
  await db.exec("set session_replication_role=replica");
  const article = {
    title: "خبر",
    title_en: null,
    description: "وصف",
    description_en: null,
    date: "2026-12-01",
  };
  for (const [kind, extra] of [
    ["news", {}],
    ["events", { status: "past" }],
  ]) {
    const row = articleToRow(kind, { ...article, ...extra });
    assert.ok(!("drive_image_urls" in row));
    const table = `club_${kind}`;
    // Only the columns a save sends; the rest keep their defaults.
    const sent = Object.entries(row).filter(([, value]) => value !== null);
    const { id } = await one(
      db,
      `insert into ${table}(${sent.map(([key]) => key)}) values(${sent.map((_, i) => `$${i + 1}`)}) returning id`,
      sent.map(([, value]) => value),
    );
    await db.query(`update ${table} set drive_image_urls=array[$1] where id=$2`, [link, id]);
    await db.query(`update ${table} set title=$1 where id=$2`, ["معدل", id]);
    const saved = await one(db, `select drive_image_urls from ${table} where id=$1`, [id]);
    assert.deepEqual(saved.drive_image_urls, [link]);
  }
});
