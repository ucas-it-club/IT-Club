import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { applyMigration, migrate } from "./helpers/migrations.mjs";
import { before, after, beforeEach, test } from "node:test";

let db;
const owner = "00000000-0000-4000-8000-000000000001",
  editor = "00000000-0000-4000-8000-000000000002",
  events = "00000000-0000-4000-8000-000000000003",
  commsA = "00000000-0000-4000-8000-000000000004",
  commsB = "00000000-0000-4000-8000-000000000005",
  media = "00000000-0000-4000-8000-000000000006",
  partners = "00000000-0000-4000-8000-000000000007",
  outsider = "00000000-0000-4000-8000-000000000008";
const q = {};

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
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];

const valid = () => ({
  [q.name]: "سارة أحمد",
  [q.about]: "أحب البرمجة",
  [q.committee]: "media",
  [q.skills]: ["design", "video"],
  [q.year]: "second",
  [q.phone]: "+970599123456",
  [q.email]: "Sara@Example.com",
  [q.student]: "120230001",
  [q.age]: 20,
  [q.born]: "2005-04-01",
  [q.rate]: 4,
});
const submit = async (
  answers = valid(),
  { slug = "join", ip = "203.0.113.7", website = "" } = {},
) =>
  (
    await db.query("select public.club_submit_form($1,$2,$3,$4) r", [
      slug,
      JSON.stringify(answers),
      website,
      ip,
    ])
  ).rows[0].r;

before(async () => {
  db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,storage to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`,
  );
  await migrate(db, { before: "form_storage" });
  // Supabase grants anon and authenticated everything on new objects by default; copy that so
  // "visitors have no rights" is proven by the migration's revokes, not by PGlite's bare defaults.
  await db.exec(
    "alter default privileges in schema public grant all on tables to anon,authenticated,service_role; alter default privileges in schema public grant all on functions to anon,authenticated,service_role; grant usage on schema public to service_role",
  );
  await applyMigration(db, "form_storage");
  for (const [id, role] of [
    [owner, "super_admin"],
    [editor, "editor"],
    [events, "events_editor"],
    [commsA, "communications_editor"],
    [commsB, "communications_editor"],
    [media, "media_editor"],
    [partners, "partnerships_editor"],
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
  const form = async (slug, kind, createdBy = null) =>
    (
      await one(
        "insert into club_forms(slug,kind,title,thank_you_message,closed_message,created_by) values($1,$2,'نموذج','شكرًا لك','النموذج مغلق',$3) returning id",
        [slug, kind, createdBy],
      )
    ).id;
  const join = await form("join", "join");
  for (const [key, kind, extra] of [
    ["name", "short_text", { required: true }],
    ["about", "long_text", {}],
    ["committee", "multiple_choice", { options: ["media", "relations"], required: true }],
    ["skills", "checkboxes", { options: ["design", "video", "code"] }],
    ["year", "dropdown", { options: ["first", "second"] }],
    ["phone", "phone", { required: true }],
    ["email", "email", { unique_answer: true }],
    ["student", "student_id", {}],
    ["age", "number", { min: 15, max: 99 }],
    ["born", "date", {}],
    ["rate", "scale", { min: 1, max: 5 }],
  ])
    q[key] = (
      await one(
        "insert into club_form_questions(form_id,position,kind,label,required,options,min,max,unique_answer) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id",
        [
          join,
          Object.keys(q).length,
          kind,
          key,
          extra.required ?? false,
          extra.options ?? null,
          extra.min ?? null,
          extra.max ?? null,
          extra.unique_answer ?? false,
        ],
      )
    ).id;
  await form("event-signup", "event");
  await form("comms-a-poll", "other", commsA);
  await form("editor-poll", "other", editor);
});
after(async () => db?.close());
beforeEach(async () => {
  await db.exec("reset role");
  await db.exec(
    "delete from club_form_responses; delete from club_private.form_rate; update club_forms set opens_at=null, closes_at=null, max_responses=null",
  );
});

test("a visitor's valid answers to an open form are stored", async () => {
  await asService();
  assert.equal(await submit(), "شكرًا لك");
  await db.exec("reset role");
  const row = await one(
    "select f.slug, r.answers from club_form_responses r join club_forms f on f.id=r.form_id",
  );
  assert.equal(row.slug, "join");
  assert.equal(row.answers[q.phone], "+970599123456");
  assert.deepEqual(row.answers[q.skills], ["design", "video"]);
});

test("optional questions may be left out or empty", async () => {
  await asService();
  await submit({
    [q.name]: "سارة",
    [q.committee]: "relations",
    [q.phone]: "+970599123456",
    [q.email]: "a@b.co",
    [q.about]: "",
    [q.skills]: [],
  });
});

test("each invalid answer is refused and names its question", async () => {
  await asService();
  for (const [key, value] of [
    ["name", undefined],
    ["name", "   "],
    ["name", "a".repeat(301)],
    ["about", "a".repeat(5001)],
    ["committee", "development"],
    ["skills", ["design", "cooking"]],
    ["skills", ["design", "design"]],
    ["skills", "design"],
    ["year", "third"],
    ["phone", "0599123456"],
    ["phone", "+97059"],
    ["email", "not-an-email"],
    ["student", "320230001"],
    ["student", "12023000"],
    ["age", 14],
    ["age", "20"],
    ["born", "2005-02-30"],
    ["born", "yesterday"],
    ["rate", 6],
    ["rate", 2.5],
  ]) {
    const answers = { ...valid(), [q[key]]: value };
    if (value === undefined) delete answers[q[key]];
    await assert.rejects(
      submit(answers),
      (e) => /form_invalid/.test(e.message) && e.detail === q[key],
      `${key} = ${JSON.stringify(value)}`,
    );
  }
  await assert.rejects(
    submit({ ...valid(), "00000000-0000-4000-8000-0000000000ff": "x" }),
    /form_invalid/,
  );
  await assert.rejects(submit([1, 2]), /form_invalid/);
});

test("closed, not yet open, full, unknown forms and honeypot hits are refused", async () => {
  await asService();
  await assert.rejects(submit(valid(), { website: "http://spam.example" }), /form_rejected/);
  await assert.rejects(submit(valid(), { slug: "nope" }), /form_not_found/);
  await db.exec(
    "reset role; update club_forms set closes_at=now()-interval '1 minute' where slug='join'",
  );
  await asService();
  await assert.rejects(submit(), /form_closed/);
  await db.exec(
    "reset role; update club_forms set closes_at=null, opens_at=now()+interval '1 day' where slug='join'",
  );
  await asService();
  await assert.rejects(submit(), /form_closed/);
  await db.exec(
    "reset role; update club_forms set opens_at=null, max_responses=1 where slug='join'",
  );
  await asService();
  await submit();
  await assert.rejects(submit({ ...valid(), [q.email]: "other@example.com" }), /form_full/);
});

test("one response per email: the same address in another case is a duplicate", async () => {
  await asService();
  await submit();
  await assert.rejects(
    submit({ ...valid(), [q.email]: " sara@example.COM " }, { ip: "198.51.100.1" }),
    /form_duplicate/,
  );
  await submit({ ...valid(), [q.email]: "other@example.com" });
});

test("a 6th submission to one form within an hour from one IP is refused", async () => {
  await asService();
  for (let i = 0; i < 5; i++) await submit({ ...valid(), [q.email]: `s${i}@example.com` });
  await assert.rejects(submit({ ...valid(), [q.email]: "s5@example.com" }), /form_rate_limited/);
  await submit({ ...valid(), [q.email]: "s6@example.com" }, { ip: "198.51.100.9" });
});

test("visitors and admins cannot submit directly or touch the tables", async () => {
  for (const id of [null, owner]) {
    await as(id);
    await assert.rejects(submit(), /permission denied/);
    await assert.rejects(
      db.query(
        "insert into club_form_responses(form_id,answers) select id,'{}' from club_forms limit 1",
      ),
    );
  }
  await as(null);
  for (const table of [
    "club_forms",
    "club_form_questions",
    "club_form_responses",
    "club_private.form_rate",
  ])
    await assert.rejects(db.query(`select * from ${table}`), /permission denied/, table);
});

test("a visitor reads an open form's questions, and only the closed message once it closes", async () => {
  await as(null);
  const form = (await one("select public.club_form('join') f")).f;
  assert.equal(form.state, "open");
  assert.equal(form.questions.length, 11);
  assert.equal(form.questions[0].id, q.name);
  assert.equal(form.created_by, undefined);
  assert.equal((await one("select public.club_form('nope') f")).f, null);
  await db.exec(
    "reset role; update club_forms set closes_at=now()-interval '1 minute' where slug='join'",
  );
  await as(null);
  const closed = (await one("select public.club_form('join') f")).f;
  assert.equal(closed.state, "closed");
  assert.equal(closed.closed_message, "النموذج مغلق");
  assert.equal(closed.questions, undefined);
  await db.exec(
    "reset role; update club_forms set closes_at=null, max_responses=0 where slug='join'",
  );
  await as(null);
  assert.equal((await one("select public.club_form('join') f")).f.state, "full");
});

test("each admin role reads exactly its forms, questions and responses", async () => {
  await asService();
  await submit();
  const all = ["comms-a-poll", "editor-poll", "event-signup", "join"];
  for (const [id, slugs] of [
    [owner, all],
    [editor, all],
    [events, ["event-signup"]],
    [commsA, ["comms-a-poll", "join"]],
    [commsB, ["join"]],
    [media, []],
    [partners, []],
    [outsider, []],
  ]) {
    await as(id);
    const forms = (await db.query("select slug from club_forms order by slug")).rows.map(
      (r) => r.slug,
    );
    assert.deepEqual(forms, slugs, id);
    const questions = (await one("select count(*)::int n from club_form_questions")).n;
    assert.equal(questions, slugs.includes("join") ? 11 : 0, id);
    const responses = (await one("select count(*)::int n from club_form_responses")).n;
    assert.equal(responses, slugs.includes("join") ? 1 : 0, id);
  }
});

test("admins write only the forms they can read", async () => {
  await as(events);
  await db.query("insert into club_forms(slug,kind,title) values('ev-two','event','فعالية')");
  await assert.rejects(
    db.query("insert into club_forms(slug,kind,title) values('ev-join','join','x')"),
    /row-level security/,
  );
  await as(commsB);
  await db.query("insert into club_forms(slug,kind,title) values('b-poll','other','استطلاع')");
  assert.equal(
    (await one("select created_by from club_forms where slug='b-poll'")).created_by,
    commsB,
  );
  await as(media);
  await assert.rejects(
    db.query("insert into club_forms(slug,kind,title) values('m-poll','other','x')"),
    /row-level security/,
  );
  await as(commsA);
  const changed = await db.query("update club_forms set title='تغيير' where slug='b-poll'");
  assert.equal(changed.affectedRows, 0);
  await db.exec("reset role; delete from club_forms where slug in ('ev-two','b-poll')");
});
