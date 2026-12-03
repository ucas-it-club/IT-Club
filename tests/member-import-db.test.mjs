import { PGlite } from "@electric-sql/pglite";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";

// Issue #55: the import RPC saves all valid rows or none, and only super admins delete members.
const bootstrap = `create role anon;create role authenticated;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,storage to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`;
const users = {
  super_admin: "00000000-0000-4000-8000-000000000001",
  editor: "00000000-0000-4000-8000-000000000002",
  communications_editor: "00000000-0000-4000-8000-000000000003",
  events_editor: "00000000-0000-4000-8000-000000000004",
  media_editor: "00000000-0000-4000-8000-000000000005",
  partnerships_editor: "00000000-0000-4000-8000-000000000006",
};

let db;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const as = async (user) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user ?? ""]);
  await db.exec(user ? "set role authenticated" : "set role anon");
};
const importMembers = (members) =>
  db.query("select public.club_import_members($1::jsonb) n", [JSON.stringify(members)]);
const member = (n, extra = {}) => ({
  title: `عضو ${n}`,
  title_en: `Member ${n}`,
  committee: "media",
  role: "",
  role_en: "",
  email: "",
  whatsapp: "",
  student_id: "",
  ...extra,
});
const count = async () => {
  await db.exec("reset role");
  return Number((await one("select count(*) from club_members")).count);
};

before(async () => {
  db = new PGlite();
  await db.exec(bootstrap);
  await migrate(db);
  for (const [role, id] of Object.entries(users)) {
    await db.query("insert into auth.users values($1,$2)", [id, `${id}@example.invalid`]);
    await db.query("insert into club_admins values($1,$2,$3,$4)", [
      id,
      role,
      `${id}@example.invalid`,
      role,
    ]);
  }
});
after(async () => db?.close());

test("a super admin imports members hidden from the team page, with WhatsApp", async () => {
  await as(users.super_admin);
  const { n } = await one("select public.club_import_members($1::jsonb) n", [
    JSON.stringify([
      member(1, {
        role: "مصمم",
        role_en: "Designer",
        email: "one@example.org",
        whatsapp: "+970599000001",
        student_id: "120230001",
      }),
      // The same English name twice still gets two slugs.
      member(2, { title_en: "Member 1", committee: "activities" }),
    ]),
  ]);
  assert.equal(n, 2);
  const rows = (
    await db.query(
      `select m.title_en, m.role_en, m.committee, m.is_founder, m.show_on_team, m.profile_enabled, m.member_status,
         m.email, m.student_id, m.slug, m.description, m.description_en, p.whatsapp
       from club_members m left join club_member_private p on p.member_id = m.id
       order by m.title`,
    )
  ).rows;
  assert.equal(rows.length, 2);
  assert.deepEqual(
    rows.map((r) => [r.title_en, r.committee, r.is_founder, r.show_on_team, r.member_status]),
    [
      ["Member 1", "media", false, false, "active"],
      ["Member 1", "activities", false, false, "active"],
    ],
  );
  assert.deepEqual(
    rows.map((r) => r.profile_enabled),
    [false, false],
  );
  assert.equal(rows[0].role_en, "Designer");
  assert.equal(rows[0].email, "one@example.org");
  assert.equal(rows[0].student_id, "120230001");
  assert.equal(rows[0].whatsapp, "+970599000001");
  assert.equal(rows[1].whatsapp, null);
  assert.notEqual(rows[0].slug, rows[1].slug);
  assert.ok(rows[0].description.length >= 2 && rows[0].description_en.length >= 2);
});

test("one bad row saves nothing", async () => {
  const before = await count();
  await as(users.super_admin);
  // The second row reuses an existing student ID.
  await assert.rejects(
    importMembers([member(3), member(4, { student_id: "120230001" })]),
    /student_id/,
  );
  await assert.rejects(importMembers([member(5), member(6, { email: "ONE@example.org" })]));
  assert.equal(await count(), before);
});

test("committee editors import only their committees and cannot write WhatsApp", async () => {
  const before = await count();
  await as(users.events_editor);
  await assert.rejects(
    importMembers([member(7, { committee: "media" })]),
    /Member access required/,
  );
  await assert.rejects(
    importMembers([member(8, { committee: "activities", whatsapp: "+970599000008" })]),
    /row-level security/,
  );
  assert.equal(await count(), before);
  await as(users.events_editor);
  await importMembers([member(9, { committee: "activities" })]);
  assert.equal(await count(), before + 1);
});

test("visitors and admins without member access cannot import", async () => {
  for (const user of [undefined, users.media_editor, users.partnerships_editor]) {
    await as(user);
    await assert.rejects(
      importMembers([member(10)]),
      /permission denied|row-level security|Member access required/,
    );
  }
});

test("visitors cannot call the import at all", async () => {
  await as();
  await assert.rejects(importMembers([member(11)]), /permission denied for function/);
});

test("only super admins delete members", async () => {
  await db.exec("reset role");
  const { id } = await one("select id from club_members where committee='activities' limit 1");
  for (const role of Object.keys(users).filter((r) => r !== "super_admin")) {
    await as(users[role]);
    const deleted = await db.query("delete from club_members where id=$1 returning id", [id]);
    assert.equal(deleted.rows.length, 0, role);
  }
  await as(users.super_admin);
  const deleted = await db.query("delete from club_members where id=$1 returning id", [id]);
  assert.equal(deleted.rows.length, 1);
});

test("admins still update members of their committees", async () => {
  await db.exec("reset role");
  const { id } = await one("select id from club_members where committee='activities' limit 1");
  await as(users.events_editor);
  const updated = await db.query(
    "update club_members set member_status='alumni', show_on_team=true where id=$1 returning id",
    [id],
  );
  assert.equal(updated.rows.length, 1);
});
