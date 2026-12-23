// Until ticket/95-drop-drive-columns lands, the columns stay and the new site never writes them.
import { PGlite } from "@electric-sql/pglite";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase, one } from "./helpers/supabase-fake.mjs";
import { close, load } from "./helpers/render.mjs";

after(close);

const link = "https://drive.google.com/thumbnail?id=abcdefghij&sz=w2000";

test("new saves succeed beside the Drive columns, and an edit keeps stored links", async () => {
  const { articleToRow } = await load("/src/lib/club/public-api.ts");
  const { blankPairsToNull } = await load("/src/lib/club/model.ts");
  const db = new PGlite();
  await fakeSupabase(db);
  await migrate(db);
  const owner = "00000000-0000-4000-8000-000000000001";
  await db.query("insert into auth.users values($1,'o@example.invalid')", [owner]);
  await db.query("insert into club_admins values($1,'Owner','o@example.invalid','super_admin')", [
    owner,
  ]);
  await actAs(db, owner);
  const article = {
    title: "خبر",
    title_en: "",
    description: "وصف",
    description_en: "",
    date: "2026-12-01",
  };
  for (const [kind, extra] of [
    ["news", { featured: false }],
    ["events", { status: "past" }],
  ]) {
    // Every key a save sends, nulls included.
    const row = {
      ...blankPairsToNull(articleToRow(kind, { ...article, ...extra })),
      ...(kind === "news" ? { publication_status: "draft" } : {}),
    };
    assert.ok(!("drive_image_urls" in row));
    const table = `club_${kind}`;
    const { id } = await one(
      db,
      `insert into ${table}(${Object.keys(row)}) values(${Object.keys(row).map((_, i) => `$${i + 1}`)}) returning id`,
      Object.values(row),
    );
    await db.query(`update ${table} set drive_image_urls=array[$1] where id=$2`, [link, id]);
    await db.query(`update ${table} set title=$1 where id=$2`, ["معدل", id]);
    const saved = await one(db, `select drive_image_urls from ${table} where id=$1`, [id]);
    assert.deepEqual(saved.drive_image_urls, [link]);
  }
});
