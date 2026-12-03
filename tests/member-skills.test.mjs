import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";

// Issue #98: admin-managed skill list, per-member levels and software. Only
// admins read them; only admins who can manage a member set that member's.
const load = (file) => {
  const out = {};
  vm.runInNewContext(
    ts.transpileModule(
      readFileSync(file, "utf8").replaceAll("import.meta.env", "({ SSR: true })"),
      {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      },
    ).outputText,
    { exports: out, URL, URLSearchParams, AbortSignal, Response },
  );
  return out;
};
const skills = load("src/lib/club/skills.ts");
const api = load("src/lib/club/public-api.ts");

// Supabase grants new public tables to anon by default; reproduce that so the
// anon tests fail if a migration forgets its revoke.
const bootstrap = `create role anon;create role authenticated;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,storage to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;alter default privileges in schema public grant all on tables to anon,authenticated;alter default privileges in schema public grant all on functions to anon,authenticated;`;
const users = {
  super_admin: "00000000-0000-4000-8000-000000000001",
  editor: "00000000-0000-4000-8000-000000000002",
  communications_editor: "00000000-0000-4000-8000-000000000003",
  events_editor: "00000000-0000-4000-8000-000000000004",
  media_editor: "00000000-0000-4000-8000-000000000005",
  partnerships_editor: "00000000-0000-4000-8000-000000000006",
};

let db;
const member = {};
let video;
let design;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const as = async (user) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user ?? ""]);
  await db.exec(user ? "set role authenticated" : "set role anon");
};
const denied = (promise) => assert.rejects(promise, /permission denied|row-level security/);
const save = (memberId, software, list) =>
  db.query("select club_save_member_skills($1,$2,$3)", [memberId, software, JSON.stringify(list)]);
const levelsOf = async (memberId) =>
  (
    await db.query(
      "select skill_id,level from club_member_skills where member_id=$1 order by level",
      [memberId],
    )
  ).rows;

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
  for (const [key, committee, founder] of [
    ["media", "media", false],
    ["activities", "activities", false],
    ["founder", "administrative", true],
  ])
    member[key] = (
      await one(
        `insert into club_members(title,title_en,description,description_en,committee,is_founder)
         values('عضو','Member','وصف','About',$1,$2) returning id`,
        [committee, founder],
      )
    ).id;
});
after(async () => db?.close());

test("editors manage the skill list in Arabic and English", async () => {
  await as(users.editor);
  video = (
    await one("insert into club_skills(name,name_en) values('مونتاج','Video editing') returning id")
  ).id;
  design = (
    await one("insert into club_skills(name,name_en) values('تصميم','Design') returning id")
  ).id;
  await db.query("update club_skills set name_en='Video editing (Premiere)' where id=$1", [video]);
  await assert.rejects(db.query("insert into club_skills(name,name_en) values('x','')"), /check/);
  for (const role of [
    "communications_editor",
    "events_editor",
    "media_editor",
    "partnerships_editor",
  ]) {
    await as(users[role]);
    await denied(db.query("insert into club_skills(name,name_en) values('رسم','Drawing')"));
    assert.equal(
      (await db.query("update club_skills set name='x' where id=$1", [video])).affectedRows,
      0,
    );
  }
});

test("visitors cannot read the skill list, levels, software or call the save", async () => {
  await as(users.super_admin);
  await save(member.media, "Premiere, Figma", [{ skill_id: video, level: "expert" }]);
  await as(null);
  await denied(db.query("select * from club_skills"));
  await denied(db.query("select * from club_member_skills"));
  await denied(db.query("select software from club_members"));
  await denied(save(member.media, null, []));
  await as(users.super_admin);
});

test("a save replaces the member's levels and software", async () => {
  await as(users.editor);
  await save(member.media, "  Premiere  ", [
    { skill_id: video, level: "good" },
    { skill_id: design, level: "basic" },
  ]);
  assert.deepEqual(
    (await levelsOf(member.media)).map((row) => [row.skill_id, row.level]),
    [
      [design, "basic"],
      [video, "good"],
    ],
  );
  assert.equal(
    (await one("select software from club_members where id=$1", [member.media])).software,
    "Premiere",
  );
  await save(member.media, "", [{ skill_id: design, level: "expert" }]);
  assert.deepEqual(
    (await levelsOf(member.media)).map((row) => row.skill_id),
    [design],
  );
  assert.equal(
    (await one("select software from club_members where id=$1", [member.media])).software,
    null,
  );
  await assert.rejects(save(member.media, null, [{ skill_id: video, level: "master" }]), /check/);
  assert.deepEqual(
    (await levelsOf(member.media)).map((row) => row.level),
    ["expert"],
  );
});

test("committee editors set levels only for members they manage", async () => {
  await as(users.communications_editor);
  await save(member.media, "Canva", [{ skill_id: video, level: "basic" }]);
  await denied(save(member.activities, null, [{ skill_id: video, level: "basic" }]));
  await denied(save(member.founder, null, [{ skill_id: video, level: "basic" }]));
  await denied(
    db.query("insert into club_member_skills values($1,$2,'basic')", [member.activities, design]),
  );
  await as(users.events_editor);
  await save(member.activities, null, [{ skill_id: design, level: "good" }]);
  await denied(save(member.media, null, []));
  for (const role of ["media_editor", "partnerships_editor"]) {
    await as(users[role]);
    await denied(save(member.media, null, []));
    assert.equal((await db.query("delete from club_member_skills")).affectedRows, 0);
  }
  await as(users.editor);
  assert.deepEqual(
    (await levelsOf(member.media)).map((row) => row.level),
    ["basic"],
  );
});

test("deleting a skill removes it from members", async () => {
  await as(users.super_admin);
  await db.query("delete from club_skills where id=$1", [video]);
  assert.deepEqual((await levelsOf(member.media)).length, 0);
});

test("software stays out of the public member select", () => {
  assert.doesNotMatch(api.columnList("members"), /software/);
});

test("filter keeps members with the skill at or above the level", () => {
  const rows = [
    { member_id: "a", skill_id: "video", level: "expert" },
    { member_id: "b", skill_id: "video", level: "basic" },
    { member_id: "c", skill_id: "design", level: "expert" },
  ];
  const pick = (skill, level) =>
    ["a", "b", "c", "d"].filter((id) => skills.hasSkill(rows, id, skill, level));
  assert.deepEqual(pick("video", "good"), ["a"]);
  assert.deepEqual(pick("video", "basic"), ["a", "b"]);
  assert.deepEqual(pick("design", "expert"), ["c"]);
  assert.deepEqual(pick("", "expert"), ["a", "b", "c", "d"]);
});

test("form values become a save, or null when the fields were not shown", () => {
  assert.equal(skills.memberSkillsFromForm({ title: "x" }), null);
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        skills.memberSkillsFromForm({
          software: "  Figma ",
          "skill:s1": "good",
          "skill:s2": "none",
          "skill:s3": "expert",
        }),
      ),
    ),
    {
      software: "Figma",
      skills: [
        { skill_id: "s1", level: "good" },
        { skill_id: "s3", level: "expert" },
      ],
    },
  );
});
