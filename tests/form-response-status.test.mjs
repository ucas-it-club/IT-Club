import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase, one } from "./helpers/supabase-fake.mjs";
import { after, before, beforeEach, test } from "node:test";

let db;
const uid = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const roles = {
  super_admin: uid(1),
  editor: uid(2),
  events_editor: uid(3),
  communications_editor: uid(4),
  media_editor: uid(5),
  partnerships_editor: uid(6),
};
const response = {};

before(async () => {
  db = new PGlite();
  await fakeSupabase(db, { serviceRole: true });
  await migrate(db);
  for (const [role, id] of Object.entries(roles)) {
    await db.query("insert into auth.users values($1,$2)", [id, `${role}@example.invalid`]);
    await db.query("insert into club_admins values($1,$2,$3,$4)", [
      id,
      role,
      `${role}@example.invalid`,
      role,
    ]);
  }
  for (const kind of ["join", "event"]) {
    const form = await one(
      db,
      "insert into club_forms(slug,kind,title) values($1,$2,'نموذج') returning id",
      [kind, kind],
    );
    response[kind] = (
      await one(
        db,
        "insert into club_form_responses(form_id,answers) values($1,'{}') returning id",
        [form.id],
      )
    ).id;
  }
});
after(async () => db?.close());
beforeEach(async () => {
  await db.exec("reset role; update club_form_responses set status='new', is_read=false");
});

const mark = () =>
  db.query("update club_form_responses set status='accepted', is_read=true returning id");

test("a response arrives new and unread", async () => {
  const row = await one(db, "select status,is_read from club_form_responses limit 1");
  assert.deepEqual(row, { status: "new", is_read: false });
});

test("each role changes only the responses of forms it can see", async () => {
  for (const [role, kinds] of [
    ["super_admin", ["join", "event"]],
    ["editor", ["join", "event"]],
    ["events_editor", ["event"]],
    ["communications_editor", ["join"]],
    ["media_editor", []],
    ["partnerships_editor", []],
  ]) {
    await db.exec("reset role; update club_form_responses set status='new', is_read=false");
    await actAs(db, roles[role]);
    const changed = (await mark()).rows.map((r) => r.id).sort();
    assert.deepEqual(changed, kinds.map((k) => response[k]).sort(), role);
  }
});

test("only status and read can change, to known values, and never by visitors", async () => {
  await actAs(db, roles.super_admin);
  for (const set of ["answers='{}'", "form_id=form_id", "created_at=now()"])
    await assert.rejects(
      db.query(`update club_form_responses set ${set}`),
      /permission denied/,
      set,
    );
  await assert.rejects(db.query("update club_form_responses set status='maybe'"), /check/);
  await actAs(db, null);
  await assert.rejects(mark(), /permission denied/);
});
