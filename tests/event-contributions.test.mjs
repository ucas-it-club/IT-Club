import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { applyMigration, migrate } from "./helpers/migrations.mjs";
import { before, after, test } from "node:test";

// Issue #100: club_event_people becomes the private Contribution log.
let db, eventId, memberId, legacyId;
const owner = "00000000-0000-4000-8000-000000000001",
  events = "00000000-0000-4000-8000-000000000002",
  media = "00000000-0000-4000-8000-000000000003",
  outsider = "00000000-0000-4000-8000-000000000004";

async function as(id) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
  await db.exec("set role " + (id ? "authenticated" : "anon"));
}
const save = (people) =>
  db.query("select club_save_event_people($1,$2)", [eventId, JSON.stringify(people)]);
const rows = async () =>
  (
    await db.query(
      "select * from club_event_people where event_id=$1 order by role, display_order",
      [eventId],
    )
  ).rows;
const work = (extra = {}) => ({
  role: "design",
  member_id: memberId,
  name: "عضو النادي",
  details: "صمم ملصق الفعالية",
  hours: 3.5,
  proof_url: "https://drive.google.com/file/d/poster",
  show_on_event_page: false,
  ...extra,
});

before(async () => {
  db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,storage to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`,
  );
  await migrate(db, { before: "event_contributions" });
  for (const [id, role] of [
    [owner, "super_admin"],
    [events, "events_editor"],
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
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
  eventId = (
    await db.query(
      `insert into club_events(title,title_en,description,description_en,images,date,status)
       values('فعالية','Event','تفاصيل','Details','{}','2026-11-10','past') returning id`,
    )
  ).rows[0].id;
  memberId = (
    await db.query(
      `insert into club_members(title,title_en,description,description_en,images,committee,is_founder)
       values('عضو النادي','Club Member','وصف العضو','Member description','{}','media',false) returning id`,
    )
  ).rows[0].id;
  // A presenter saved before the Contribution log existed.
  legacyId = (
    await db.query(
      "insert into club_event_people(event_id,role,name,bio) values($1,'presenter','ضيف قديم','نبذة') returning id",
      [eventId],
    )
  ).rows[0].id;
  await applyMigration(db, "event_contributions");
});
after(async () => db?.close());

test("existing presenters carry over shown on the Event page", async () => {
  await as(null);
  const { rows: seen } = await db.query(
    "select id, name, show_on_event_page from club_event_people where event_id=$1",
    [eventId],
  );
  assert.deepEqual(seen, [{ id: legacyId, name: "ضيف قديم", show_on_event_page: true }]);
});

test("visitors read only shown rows and never the private columns", async () => {
  await as(events);
  await save([
    { id: legacyId, role: "presenter", name: "ضيف قديم", bio: "نبذة", hours: 2 },
    work(),
  ]);
  await as(null);
  const { rows: seen } = await db.query(
    "select role, name from club_event_people where event_id=$1",
    [eventId],
  );
  assert.deepEqual(seen, [{ role: "presenter", name: "ضيف قديم" }]);
  // The public site's select list (public-api.ts) must stay inside the anon grant.
  await db.query(
    "select id,event_id,member_id,role,name,name_en,bio,bio_en,linkedin_url,github_url,display_order from club_event_people order by display_order desc, id",
  );
  for (const column of ["hours", "details", "proof_url", "approved_by", "*"])
    await assert.rejects(
      () => db.query(`select ${column} from club_event_people`),
      /permission denied/,
      column,
    );
  for (const id of [outsider, media]) {
    await as(id);
    assert.equal((await db.query("select id from club_event_people")).rows.length, 0, id);
  }
  await as(events);
  assert.equal((await rows()).length, 2);
});

test("saving again keeps hours, proof, details and the first approver", async () => {
  await as(events);
  await save([work()]);
  const [first] = await rows();
  assert.equal(first.approved_by, events);
  await as(owner);
  await save([{ ...work({ hours: 4 }), id: first.id }, work({ role: "coordination", hours: 1 })]);
  const [coordination, design] = await rows();
  assert.equal(coordination.role, "coordination");
  assert.equal(coordination.approved_by, owner);
  assert.equal(design.id, first.id);
  assert.equal(design.approved_by, events, "a later save keeps the approver");
  assert.equal(Number(design.hours), 4);
  assert.equal(design.details, "صمم ملصق الفعالية");
  assert.equal(design.proof_url, "https://drive.google.com/file/d/poster");
});

test("new roles are not capped at six; presenters still are", async () => {
  await as(events);
  await save([1, 2, 3, 4, 5, 6, 7, 8].map((n) => work({ role: "media_coverage", hours: n })));
  assert.equal((await rows()).length, 8);
  const presenter = (n) => ({ role: "presenter", name: "ضيف " + n, bio: "نبذة" });
  await assert.rejects(() => save([1, 2, 3, 4, 5, 6, 7].map(presenter)), /At most 6/);
});

test("rejects bad contributions", async () => {
  await as(events);
  for (const bad of [
    work({ member_id: null }),
    work({ hours: 0 }),
    work({ hours: 1001 }),
    work({ proof_url: "http://example.com" }),
    work({ show_on_event_page: true }),
    work({ role: "host" }),
  ])
    await assert.rejects(() => save([bad]), JSON.stringify(bad));
});
