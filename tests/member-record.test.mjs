import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";

// Issue #96: the member record gains status, public profile details and
// private details only super admins can read.
const source = readFileSync("src/lib/club/public-api.ts", "utf8").replaceAll(
  "import.meta.env",
  "({ SSR: true })",
);
const api = {};
vm.runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  { exports: api, URL, URLSearchParams, AbortSignal, Response },
);

const bootstrap = `create role anon;create role authenticated;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,storage to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`;
const users = {
  super_admin: "00000000-0000-4000-8000-000000000001",
  editor: "00000000-0000-4000-8000-000000000002",
  communications_editor: "00000000-0000-4000-8000-000000000003",
  events_editor: "00000000-0000-4000-8000-000000000004",
  media_editor: "00000000-0000-4000-8000-000000000005",
};
const others = Object.keys(users).filter((role) => role !== "super_admin");

let db;
let memberId;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const as = async (user) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user ?? ""]);
  await db.exec(user ? "set role authenticated" : "set role anon");
};
const denied = (promise) => assert.rejects(promise, /permission denied|row-level security/);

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
  await as(users.super_admin);
  memberId = (
    await one(
      `insert into club_members(title,title_en,description,description_en,committee,is_founder,
        student_id,email,certificate_name_en,campus_branch,major,graduation_year,joined_on,behance_url)
       values('عضو','Member','وصف','About','media',false,'120230001','m@example.org',
        'Full English Name','female','Software Engineering',2027,'2025-10-01',
        'https://www.behance.net/example') returning id`,
    )
  ).id;
  await db.query(
    `insert into club_member_private(member_id,whatsapp,shirt_size,equipment,notes)
     values($1,'+970599000000','L','Laptop, camera','Reliable')`,
    [memberId],
  );
});
after(async () => db?.close());

test("status accepts active, inactive, alumni and withdrawn only", async () => {
  await as(users.super_admin);
  for (const status of ["active", "inactive", "alumni", "withdrawn"])
    await db.query("update club_members set member_status=$1 where id=$2", [status, memberId]);
  await assert.rejects(
    db.query("update club_members set member_status='left' where id=$1", [memberId]),
    /club_members_member_status/,
  );
  await db.query("update club_members set member_status='active' where id=$1", [memberId]);
});

test("new public fields are checked", async () => {
  await as(users.super_admin);
  for (const [column, value] of [
    ["behance_url", "http://www.behance.net/x"],
    ["graduation_year", 1990],
    ["certificate_name_en", "x"],
    ["campus_branch", "both"],
  ])
    await assert.rejects(
      db.query(`update club_members set ${column}=$1 where id=$2`, [value, memberId]),
      /check constraint/,
    );
});

test("visitors read the public columns but not student ID, email or private details", async () => {
  await as();
  const row = await one(`select ${api.columnList("members")} from club_members where id=$1`, [
    memberId,
  ]);
  assert.equal(row.member_status, "active");
  // The member record is admin-only (20261203160000_review_fixes).
  await denied(db.query("select certificate_name_en from club_members"));
  await denied(db.query("select student_id from club_members"));
  await denied(db.query("select email from club_members"));
  await denied(db.query("select * from club_member_private"));
  await denied(db.query("insert into club_member_private(member_id) values($1)", [memberId]));
});

test("admins other than super admins cannot read or write private details", async () => {
  for (const role of others) {
    await as(users[role]);
    assert.equal((await db.query("select * from club_member_private")).rows.length, 0, role);
    assert.equal(
      (await db.query("update club_member_private set notes='x' returning member_id")).rows.length,
      0,
      role,
    );
    assert.equal(
      (await db.query("delete from club_member_private returning member_id")).rows.length,
      0,
      role,
    );
    await denied(
      db.query("insert into club_member_private(member_id,notes) values($1,'x')", [memberId]),
    );
  }
  await as(users.super_admin);
  assert.equal((await one("select notes from club_member_private")).notes, "Reliable");
});

test("super admins read, change and remove private details", async () => {
  await as(users.super_admin);
  const row = await one("select * from club_member_private where member_id=$1", [memberId]);
  assert.equal(row.whatsapp, "+970599000000");
  assert.equal(row.shirt_size, "L");
  await db.query(
    `insert into club_member_private(member_id,shirt_size) values($1,'XL')
     on conflict(member_id) do update set shirt_size=excluded.shirt_size`,
    [memberId],
  );
  assert.equal((await one("select shirt_size from club_member_private")).shirt_size, "XL");
  await assert.rejects(
    db.query("update club_member_private set shirt_size='huge'"),
    /check constraint/,
  );
  await assert.rejects(
    db.query("update club_member_private set whatsapp='call me'"),
    /check constraint/,
  );
  await db.query("delete from club_members where id=$1", [memberId]);
  assert.equal((await db.query("select * from club_member_private")).rows.length, 0);
});

test("member saves carry the record and status, never student ID or email", () => {
  const record = {
    certificateName_en: "Full English Name",
    campusBranch: "female",
    major: "Software Engineering",
    graduationYear: 2027,
    joinedOn: "2025-10-01",
    behanceUrl: "https://www.behance.net/example",
  };
  const row = api.toColumns("memberRecord", record);
  assert.equal(row.certificate_name_en, "Full English Name");
  assert.equal(row.graduation_year, 2027);
  assert.equal(row.joined_on, "2025-10-01");
  assert.equal(row.behance_url, "https://www.behance.net/example");
  assert.deepEqual(JSON.parse(JSON.stringify(api.fromColumns("memberRecord", row))), record);
  const member = api.toColumns("members", { ...record, memberStatus: "alumni" });
  assert.equal(member.member_status, "alumni");
  // The public select and the record never overlap, so visitors' reads stay inside their grant.
  assert.doesNotMatch(
    api.columnList("members"),
    /student_id|email|whatsapp|notes|certificate|major|graduation|joined|behance|campus/,
  );
});
