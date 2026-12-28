import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { migrate } from "./helpers/migrations.mjs";
import { fakeSupabase, one } from "./helpers/supabase-fake.mjs";
import { close, load } from "./helpers/render.mjs";

let db;

before(async () => {
  db = new PGlite();
  await fakeSupabase(db, { serviceRole: true });
  await migrate(db);
  await db.exec(`insert into club_settings(id, email, team_visible, registration_open)
    values ('public', 'old@example.test', false, false)
    on conflict (id) do update
      set email = excluded.email, team_visible = false, registration_open = false`);
});
after(async () => {
  await close();
  await db.close();
});

test("a setting someone else changed after this admin loaded survives the flip", async (t) => {
  const sent = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    sent.push([init.method, url.pathname, url.searchParams.get("id"), JSON.parse(init.body)]);
    return Response.json({ id: "public" });
  });
  const { saveRegistrationOpen } = await load("/src/lib/club/supabase.ts");

  await db.exec("update club_settings set email = 'new@example.test', team_visible = true");
  await saveRegistrationOpen(true);

  assert.deepEqual(sent, [
    ["PATCH", "/rest/v1/club_settings", "eq.public", { registration_open: true }],
  ]);
  const columns = Object.keys(sent[0][3]);
  await db.query(
    `update club_settings set ${columns.map((c, i) => `${c} = $${i + 1}`)} where id = 'public'`,
    Object.values(sent[0][3]),
  );
  assert.deepEqual(
    await one(db, "select email, team_visible, registration_open from club_settings"),
    { email: "new@example.test", team_visible: true, registration_open: true },
  );
});
