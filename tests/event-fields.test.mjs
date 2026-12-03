import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";
import { before, after, test } from "node:test";

// Issue #101: attendee count, campus branch and partners on an event.
let db, eventId, partnerA, partnerB;
const owner = "00000000-0000-4000-8000-000000000001",
  events = "00000000-0000-4000-8000-000000000002",
  media = "00000000-0000-4000-8000-000000000003",
  partnerships = "00000000-0000-4000-8000-000000000004";

async function as(id) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
  await db.exec("set role " + (id ? "authenticated" : "anon"));
}
const savePartners = (ids, id = eventId) =>
  db.query("select club_save_event_partners($1,$2)", [id, ids]);
const linked = async () =>
  (
    await db.query(
      "select partner_id from club_event_partners where event_id=$1 order by partner_id",
      [eventId],
    )
  ).rows.map((r) => r.partner_id);

before(async () => {
  db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,storage to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`,
  );
  await migrate(db);
  for (const [id, role] of [
    [owner, "super_admin"],
    [events, "events_editor"],
    [media, "media_editor"],
    [partnerships, "partnerships_editor"],
  ]) {
    await db.query("insert into auth.users values($1,$2)", [id, id + "@example.invalid"]);
    await db.query("insert into club_admins values($1,$2,$3,$4)", [
      id,
      role,
      id + "@example.invalid",
      role,
    ]);
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
  eventId = (
    await db.query(
      `insert into club_events(title,title_en,description,description_en,date,status)
       values('فعالية','Event','وصف الفعالية','Event details','2026-11-10','past') returning id`,
    )
  ).rows[0].id;
  [partnerA, partnerB] = (
    await db.query(
      `insert into club_partners(title,title_en,description,description_en)
       values('شريك أ','Partner A','وصف','Details'),('شريك ب','Partner B','وصف','Details')
       returning id`,
    )
  ).rows
    .map((r) => r.id)
    .sort();
});
after(async () => db?.close());

test("event managers set attendee count and campus branch", async () => {
  await as(events);
  await db.query("update club_events set attendee_count=120, campus_branch='both' where id=$1", [
    eventId,
  ]);
  await as(null);
  const row = (
    await db.query("select attendee_count, campus_branch from club_events where id=$1", [eventId])
  ).rows[0];
  assert.deepEqual({ ...row }, { attendee_count: 120, campus_branch: "both" });
});

test("both fields are optional and reject bad values", async () => {
  await as(owner);
  await db.query(
    "update club_events set attendee_count=null, campus_branch=null, status='past' where id=$1",
    [eventId],
  );
  await db.query("update club_events set attendee_count=0 where id=$1", [eventId]);
  await assert.rejects(() =>
    db.query("update club_events set attendee_count=-1 where id=$1", [eventId]),
  );
  await assert.rejects(() =>
    db.query("update club_events set campus_branch='online' where id=$1", [eventId]),
  );
});

test("only event managers can set an event's partners", async () => {
  for (const id of [null, media, partnerships]) {
    await as(id);
    await assert.rejects(
      () => savePartners([partnerA]),
      id ? /Event access required/ : /permission/,
    );
  }
  await as(events);
  await savePartners([partnerA, partnerB, partnerA]);
  assert.deepEqual(await linked(), [partnerA, partnerB]);
});

test("saving replaces the list, and visitors can read it", async () => {
  await as(events);
  await savePartners([partnerB]);
  await as(null);
  assert.deepEqual(await linked(), [partnerB]);
  await assert.rejects(() =>
    db.query("insert into club_event_partners values($1,$2)", [eventId, partnerA]),
  );
  await as(events);
  await savePartners([]);
  assert.deepEqual(await linked(), []);
});

test("an unknown partner is rejected, a deleted partner drops off", async () => {
  await as(events);
  await assert.rejects(() => savePartners(["00000000-0000-4000-8000-0000000000ff"]));
  await savePartners([partnerA]);
  await as(owner);
  await db.query("delete from club_partners where id=$1", [partnerA]);
  assert.deepEqual(await linked(), []);
});
