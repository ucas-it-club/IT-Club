import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase } from "./helpers/supabase-fake.mjs";
import { before, after, test } from "node:test";

let db, newsId;
const owner = "00000000-0000-4000-8000-000000000001",
  editor = "00000000-0000-4000-8000-000000000002",
  media = "00000000-0000-4000-8000-000000000003",
  outsider = "00000000-0000-4000-8000-000000000004";
const payload = {
  title: "خبر تجريبي",
  title_en: "Demonstration news",
  description: "تفاصيل الخبر التجريبي",
  description_en: "Demonstration news details",
  images: [],
  date: "2026-11-02",
};
before(async () => {
  db = new PGlite();
  await fakeSupabase(db);
  await migrate(db, { before: "media_news_access" });
  newsId = (
    await db.query("insert into club_news(data) values($1) returning id", [JSON.stringify(payload)])
  ).rows[0].id;
  await migrate(db, { from: "media_news_access", before: "drop_content_data" });
  for (const [id, role] of [
    [owner, "super_admin"],
    [editor, "editor"],
    [media, "media_editor"],
    [outsider, null],
  ]) {
    await db.query("insert into auth.users values($1,$2)", [id, id + "@example.invalid"]);
    if (role)
      await db.query("insert into club_admins values($1,$2,$3,$4)", [
        id,
        role,
        id + "@example.invalid",
        role,
      ]);
  }
});
after(async () => db?.close());

test("legacy news remains public; new news defaults to private until the media committee publishes", async () => {
  await actAs(db, null);
  assert.equal(
    (await db.query("select publication_status from club_news where id=$1", [newsId])).rows[0]
      .publication_status,
    "published",
  );
  await actAs(db, media);
  const draft = (
    await db.query(
      "insert into club_news(data,publication_status) values($1,'draft') returning id,publication_status",
      [JSON.stringify(payload)],
    )
  ).rows[0];
  assert.equal(draft.publication_status, "draft");
  await actAs(db, null);
  assert.equal((await db.query("select id from club_news where id=$1", [draft.id])).rows.length, 0);
  await actAs(db, editor);
  assert.equal((await db.query("select id from club_news where id=$1", [draft.id])).rows.length, 0);
  await actAs(db, media);
  assert.equal(
    (
      await db.query(
        "update club_news set publication_status='published' where id=$1 returning id",
        [draft.id],
      )
    ).rows.length,
    1,
  );
  await actAs(db, null);
  assert.equal((await db.query("select id from club_news where id=$1", [draft.id])).rows.length, 1);
  await actAs(db, media);
  await db.query("update club_news set publication_status='draft' where id=$1", [draft.id]);
  await actAs(db, null);
  assert.equal((await db.query("select id from club_news where id=$1", [draft.id])).rows.length, 0);
});
test("general editors, outsiders and visitors cannot create or edit news or call the conversion RPC", async () => {
  for (const id of [editor, outsider, null]) {
    await actAs(db, id);
    await assert.rejects(() =>
      db.query("insert into club_news(data) values($1)", [JSON.stringify(payload)]),
    );
    if (id)
      assert.equal(
        (
          await db.query("update club_news set data=$1 where id=$2 returning id", [
            JSON.stringify(payload),
            newsId,
          ])
        ).rows.length,
        0,
      );
    await assert.rejects(() =>
      db.query("select club_move_article('news','events',$1,$2,null)", [
        newsId,
        JSON.stringify(payload),
      ]),
    );
  }
});
test("media role cannot write events, read submissions, change settings or assign accounts", async () => {
  await actAs(db, media);
  await assert.rejects(() =>
    db.query("insert into club_events(data) values($1)", [
      JSON.stringify({ ...payload, date: "2026-11-02", status: "past" }),
    ]),
  );
  assert.equal((await db.query("select * from club_submissions")).rows.length, 0);
  await assert.rejects(() => db.query("insert into club_settings values('public','{}')"));
  assert.equal(
    (await db.query("update club_admins set role='super_admin' where id=$1 returning id", [media]))
      .rows.length,
    0,
  );
  assert.equal(
    (await db.query("delete from club_news where id=$1 returning id", [newsId])).rows.length,
    0,
  );
});
test("media uploads are owner-scoped and cannot attach another committee private asset by URL", async () => {
  const ownAsset = "00000000-0000-4000-8000-000000000010",
    otherAsset = "00000000-0000-4000-8000-000000000011";
  await actAs(db, owner);
  const otherPath = editor + "/" + otherAsset + ".webp";
  await db.exec("reset role");
  await db.query("insert into storage.objects(bucket_id,name) values('club-media',$1)", [
    otherPath,
  ]);
  await db.query(
    "insert into club_media(id,name,path,size,mime,created_by) values($1,'Other image',$2,100,'image/webp',$3)",
    [otherAsset, otherPath, editor],
  );
  await actAs(db, media);
  const ownPath = media + "/" + ownAsset + ".webp";
  await db.query("insert into storage.objects(bucket_id,name) values('club-media',$1)", [ownPath]);
  const ownRecord = (
    await db.query(
      "insert into club_media(name,path,size,mime,created_by) values('Own image',$1,100,'image/webp',$2) returning id",
      [ownPath, media],
    )
  ).rows[0].id;
  assert.equal(
    (await db.query("select id from club_media where id=$1", [otherAsset])).rows.length,
    0,
  );
  const url = (p) =>
    "https://jxweaxenswbjpxxjmihb.supabase.co/storage/v1/object/public/club-media/" + p;
  await assert.rejects(() =>
    db.query("insert into club_news(data) values($1)", [
      JSON.stringify({ ...payload, images: [url(otherPath)] }),
    ]),
  );
  const news = (
    await db.query("insert into club_news(data) values($1) returning id", [
      JSON.stringify({ ...payload, images: [url(ownPath)] }),
    ])
  ).rows[0];
  assert.ok(news.id);
  await assert.rejects(() => db.query("select club_prepare_media_delete($1)", [ownRecord]));
  await assert.rejects(() => db.query("select club_prepare_media_delete($1)", [otherAsset]));
});
test("revocation takes effect on the next request without waiting for a new JWT", async () => {
  await actAs(db, owner);
  await db.query("delete from club_admins where id=$1", [media]);
  await actAs(db, media);
  await assert.rejects(() =>
    db.query("insert into club_news(data) values($1)", [JSON.stringify(payload)]),
  );
  assert.equal(
    (await db.query("select id from club_news where publication_status='draft'")).rows.length,
    0,
  );
});

test("a general administrator can change an existing account type and news access follows the assignment immediately", async () => {
  await actAs(db, owner);
  assert.equal(
    (
      await db.query("update club_admins set role='media_editor' where id=$1 returning id", [
        editor,
      ])
    ).rows.length,
    1,
  );
  await actAs(db, editor);
  assert.equal(
    (await db.query("select club_private.can_manage_news() as allowed")).rows[0].allowed,
    true,
  );
  await actAs(db, owner);
  await db.query("update club_admins set role='editor' where id=$1", [editor]);
  await actAs(db, editor);
  assert.equal(
    (await db.query("select club_private.can_manage_news() as allowed")).rows[0].allowed,
    false,
  );
});
