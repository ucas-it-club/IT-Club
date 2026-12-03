import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";
import { before, after, beforeEach, test } from "node:test";

// Review fixes for #96, #57 and #100 (20261203160000_review_fixes.sql), on the full schema.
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

let db, memberId, shownEvent, hiddenEvent, formId, email, name;
const owner = "00000000-0000-4000-8000-000000000001";
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
async function as(id) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
  await db.exec("set role " + (id ? "authenticated" : "anon"));
}
async function asService() {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub','',false)");
  await db.exec("set role service_role");
}
/** What the submit-form Edge Function does: count the attempt, then submit. */
async function submit(answers, { ip = "203.0.113.7", website = "" } = {}) {
  await db.query("select public.club_form_attempt($1,$2)", ["join", ip]);
  return (
    await db.query("select public.club_submit_form($1,$2,$3,$4) r", [
      "join",
      JSON.stringify(answers),
      website,
      ip,
    ])
  ).rows[0].r;
}

before(async () => {
  db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,storage to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;grant usage on schema public to service_role;`,
  );
  await migrate(db);
  await db.query("insert into auth.users values($1,'o@example.invalid')", [owner]);
  await db.query("insert into club_admins values($1,'Owner','o@example.invalid','super_admin')", [
    owner,
  ]);
  await as(owner);
  memberId = (
    await one(
      `insert into club_members(title,title_en,description,description_en,committee,is_founder,
        certificate_name_en,campus_branch,major,graduation_year,joined_on,behance_url)
       values('عضو','Member','وصف','About','media',false,'Full English Name','female',
        'Software Engineering',2027,'2025-10-01','https://www.behance.net/example') returning id`,
    )
  ).id;
  const event = async (title) =>
    (
      await one(
        `insert into club_events(title,title_en,description,description_en,images,date,status)
         values($1,$1,'تفاصيل','Details','{}','2026-11-10','past') returning id`,
        [title],
      )
    ).id;
  shownEvent = await event("Shown");
  hiddenEvent = await event("Hidden");
  for (const id of [shownEvent, hiddenEvent])
    await db.query("select club_save_event_people($1,$2)", [
      id,
      JSON.stringify([{ role: "presenter", name: "ضيف", bio: "نبذة" }]),
    ]);

  await db.exec("reset role");
  formId = (
    await one("insert into club_forms(slug,kind,title) values('join','join','نموذج') returning id")
  ).id;
  name = (
    await one(
      "insert into club_form_questions(form_id,position,kind,label,required) values($1,0,'short_text','name',true) returning id",
      [formId],
    )
  ).id;
  email = (
    await one(
      "insert into club_form_questions(form_id,position,kind,label,unique_answer) values($1,1,'email','email',true) returning id",
      [formId],
    )
  ).id;
});
after(async () => db?.close());
beforeEach(async () => {
  await db.exec("reset role; delete from club_form_responses; delete from club_private.form_rate");
});

const recordColumns = [
  "certificate_name_en",
  "campus_branch",
  "major",
  "graduation_year",
  "joined_on",
  "behance_url",
];

test("#96: visitors cannot read the member record columns", async () => {
  await as(null);
  for (const column of recordColumns)
    await assert.rejects(
      db.query(`select ${column} from club_members`),
      /permission denied/,
      column,
    );
});

test("#96: the Team page's member select still works for visitors", async () => {
  await as(null);
  const row = await one(`select ${api.columnList("members")} from club_members where id=$1`, [
    memberId,
  ]);
  assert.equal(row.title_en, "Member");
  assert.equal(row.member_status, "active");
  for (const column of recordColumns) assert.equal(row[column], undefined, column);
});

test("#96: signed-in admins still read the member record columns", async () => {
  await as(owner);
  const row = await one(`select ${api.columnList("memberRecord")} from club_members where id=$1`, [
    memberId,
  ]);
  assert.equal(row.campus_branch, "female");
  assert.equal(row.major, "Software Engineering");
});

test("#57: invalid, duplicate and honeypot attempts count toward the rate limit", async () => {
  await asService();
  await submit({ [name]: "سارة", [email]: "s@example.com" });
  await assert.rejects(submit({ [name]: "سارة", [email]: "s@example.com" }), /form_duplicate/);
  await assert.rejects(submit({ [email]: "x@example.com" }), /form_invalid/);
  await assert.rejects(
    submit({ [name]: "سارة", [email]: "y@example.com" }, { website: "spam" }),
    /form_rejected/,
  );
  await assert.rejects(submit({ [name]: "x", [email]: "not-an-email" }), /form_invalid/);
  await assert.rejects(submit({ [name]: "سارة", [email]: "z@example.com" }), /form_rate_limited/);
  await submit({ [name]: "سارة", [email]: "z@example.com" }, { ip: "198.51.100.9" });
});

test("#57: the rate limit is checked before the answers", async () => {
  await asService();
  for (let i = 0; i < 5; i++) await assert.rejects(submit({ [email]: "bad" }), /form_invalid/);
  await assert.rejects(submit({ [email]: "bad" }), /form_rate_limited/);
});

test("#57: only the Edge Function may count attempts", async () => {
  for (const id of [null, owner]) {
    await as(id);
    await assert.rejects(
      db.query("select public.club_form_attempt('join','1.2.3.4')"),
      /permission denied/,
    );
  }
});

test("#57: a unique answer may be optional; blanks are never duplicates", async () => {
  await as(null);
  const form = (await one("select public.club_form('join') f")).f;
  assert.equal(form.questions.find((q) => q.id === email).required, false);
  await asService();
  await submit({ [name]: "سارة" }, { ip: "198.51.100.1" });
  await submit({ [name]: "سارة", [email]: "" }, { ip: "198.51.100.2" });
  await submit({ [name]: "سارة", [email]: "   " }, { ip: "198.51.100.3" });
  await submit({ [name]: "سارة", [email]: "a@example.com" }, { ip: "198.51.100.4" });
  await assert.rejects(
    submit({ [name]: "سارة", [email]: "A@example.com" }, { ip: "198.51.100.5" }),
    /form_duplicate/,
  );
});

test("#100: visitors see Event people only for events they can see", async () => {
  // Events have no published flag yet; hide one the way a future flag would, through RLS.
  await db.exec(`reset role; drop policy club_events_read on public.club_events;
    create policy club_events_read on public.club_events for select to anon, authenticated
      using (title <> 'Hidden')`);
  try {
    await as(null);
    const seen = (await db.query("select event_id from club_event_people")).rows.map(
      (r) => r.event_id,
    );
    assert.deepEqual(seen, [shownEvent]);
    await as(owner);
    assert.equal((await db.query("select * from club_event_people")).rows.length, 2);
  } finally {
    await db.exec(`reset role; drop policy club_events_read on public.club_events;
      create policy club_events_read on public.club_events for select to anon, authenticated
        using (true)`);
  }
});
