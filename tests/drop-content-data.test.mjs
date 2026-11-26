import { PGlite } from "@electric-sql/pglite";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { applyMigration, migrate } from "./helpers/migrations.mjs";

// Issue #50, contract step: content tables keep only typed columns. `data` goes
// (except on form submissions), the legacy `club_content` view goes, and the
// triggers and RPCs that read `data` work from the columns instead.
const migration = "drop_content_data";
const owner = "00000000-0000-4000-8000-000000000001";
const bootstrap = `create role anon;create role authenticated;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,storage to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`;

const article = {
  title: "خبر النادي",
  title_en: "Club update",
  description: "وصف الخبر",
  description_en: "Update description",
  images: [],
  date: "2026-11-20",
};
const member = {
  title: "عضو",
  title_en: "Contract Member",
  description: "وصف",
  description_en: "About",
  images: [],
  committee: "media",
  isFounder: false,
};

let db;
let eventId;
let memberId;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const as = async (user) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user ?? ""]);
  await db.exec(user ? "set role authenticated" : "set role anon");
};

/** A fresh database migrated up to, not including, the contract migration. */
async function beforeContract() {
  const fresh = new PGlite();
  await fresh.exec(bootstrap);
  await migrate(fresh, { before: migration });
  await fresh.query("insert into auth.users values($1,$2)", [owner, "owner@example.invalid"]);
  await fresh.query(
    "insert into club_admins values($1,'Owner','owner@example.invalid','super_admin')",
    [owner],
  );
  await fresh.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
  return fresh;
}

before(async () => {
  db = await beforeContract();
  // Rows written the old way, through `data`, before the contract runs.
  eventId = (
    await one("insert into club_events(data) values($1) returning id", [
      JSON.stringify({
        ...article,
        title_en: "Old Event",
        status: "past",
        presenterName: "ضيف",
        presenterName_en: "Guest",
        presenterBio: "نبذة",
        presenterBio_en: "Bio",
      }),
    ])
  ).id;
  memberId = (
    await one("insert into club_members(data) values($1) returning id", [JSON.stringify(member)])
  ).id;
  await db.query("insert into club_settings(id,data) values('public',$1)", [
    JSON.stringify({ teamVisible: false, vision: "رؤية" }),
  ]);
  await migrate(db, { from: migration });
  await as(owner);
});

after(() => db?.close());

test("only form submissions keep a data column and club_content is gone", async () => {
  const withData = await db.query(
    "select table_name from information_schema.columns where table_schema='public' and column_name='data' order by 1",
  );
  assert.deepEqual(
    withData.rows.map((r) => r.table_name),
    ["club_submissions"],
  );
  assert.equal((await one("select to_regclass('public.club_content') r")).r, null);
  const left = await db.query(
    `select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname in ('public','club_private') and p.prokind='f' and pg_get_functiondef(p.oid) ~ '(\\mdata\\M|club_content\\M)'`,
  );
  assert.deepEqual(
    left.rows.map((r) => r.proname),
    [],
    "no trigger or RPC reads data",
  );
});

test("existing rows keep their values and the presenter", async () => {
  const event = await one("select title_en, status, date::text from club_events where id=$1", [
    eventId,
  ]);
  assert.deepEqual(event, { title_en: "Old Event", status: "past", date: "2026-11-20" });
  const presenter = await one(
    "select name, name_en, bio, bio_en, member_id from club_event_people where event_id=$1 and role='presenter'",
    [eventId],
  );
  assert.deepEqual(presenter, {
    name: "ضيف",
    name_en: "Guest",
    bio: "نبذة",
    bio_en: "Bio",
    member_id: null,
  });
  const saved = await one("select committee, is_founder, slug from club_members where id=$1", [
    memberId,
  ]);
  assert.deepEqual(saved, { committee: "media", is_founder: false, slug: "contract-member" });
  const settings = await one("select team_visible, vision from club_settings");
  assert.deepEqual(settings, { team_visible: false, vision: "رؤية" });
});

test("a column insert still gets a slug and its media links", async () => {
  const path = `${owner}/00000000-0000-4000-8000-000000000099.webp`;
  await db.exec("reset role");
  await db.query(
    "insert into club_media(name,path,size,mime,created_by) values('photo',$1,10,'image/webp',$2)",
    [path, owner],
  );
  await as(owner);
  const url = (await one("select club_private.media_url($1) url", [path])).url;
  const row = await one(
    `insert into club_news(title,title_en,description,description_en,images,date)
     values($1,$2,$3,$4,$5,$6) returning id, slug`,
    [article.title, "Fresh News", article.description, article.description_en, [url], article.date],
  );
  assert.equal(row.slug, "fresh-news");
  const linked = await db.query("select media_id from club_news_media where news_id=$1", [row.id]);
  assert.equal(linked.rows.length, 1);
  // An event presenter is saved through its RPC; nothing rebuilds a data copy.
  await db.query("select club_save_event_people($1,$2)", [
    eventId,
    JSON.stringify([{ role: "presenter", name_en: "New Guest", bio_en: "New bio" }]),
  ]);
  assert.equal(
    (await one("select name_en from club_event_people where event_id=$1", [eventId])).name_en,
    "New Guest",
  );
});

// The move RPC is closed to the app since 20261102191622_media_news_access; it
// still must not read data, so it is exercised here as the database owner.
test("moving an article between news and events keeps id, slug and created_at", async () => {
  const news = await one(
    `insert into club_news(title,title_en,description,description_en,date,publication_status,featured)
     values($1,'Moving Article',$2,$3,$4,'draft',true) returning id, slug, created_at`,
    [article.title, article.description, article.description_en, article.date],
  );
  const row = {
    title: article.title,
    title_en: "Moving Article",
    description: article.description,
    description_en: article.description_en,
    summary: null,
    summary_en: null,
    images: [],
    drive_image_urls: null,
    date: article.date,
  };
  await assert.rejects(
    () => db.query("select club_move_article('news','events',$1,'{}',null)", [news.id]),
    /permission denied/,
  );
  await db.exec("reset role");
  await db.query("select club_move_article('news','events',$1,$2,$3)", [
    news.id,
    JSON.stringify({ ...row, status: "upcoming" }),
    news.slug,
  ]);
  const event = await one("select slug, created_at, status from club_events where id=$1", [
    news.id,
  ]);
  assert.equal(event.slug, news.slug);
  assert.equal(event.created_at.toISOString(), news.created_at.toISOString());
  assert.equal(event.status, "upcoming");
  assert.equal((await db.query("select 1 from club_news where id=$1", [news.id])).rows.length, 0);

  await db.query("select club_move_article('events','news',$1,$2,$3)", [
    news.id,
    JSON.stringify({ ...row, publication_status: "draft" }),
    news.slug,
  ]);
  const back = await one("select publication_status, featured from club_news where id=$1", [
    news.id,
  ]);
  assert.deepEqual(back, { publication_status: "draft", featured: false });

  await as(owner);
});

test("team visibility saves to its column only", async () => {
  await db.query("select club_set_team_visibility(true)");
  assert.deepEqual(await one("select team_visible, vision from club_settings"), {
    team_visible: true,
    vision: "رؤية",
  });
});

test("the contract refuses to run when data and the columns disagree", async () => {
  const fresh = await beforeContract();
  try {
    await fresh.query("insert into club_members(data) values($1)", [JSON.stringify(member)]);
    // A drifted copy: the column changed without the trigger rebuilding data.
    await fresh.exec("set session_replication_role = replica");
    await fresh.query("update club_members set committee='activities'");
    await fresh.exec("set session_replication_role = origin");
    await assert.rejects(() => applyMigration(fresh, migration), /club_members/);
  } finally {
    await fresh.close();
  }
});
