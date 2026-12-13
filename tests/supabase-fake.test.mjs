import { PGlite } from "@electric-sql/pglite";
import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { actAs, asService, fakeSupabase, one } from "./helpers/supabase-fake.mjs";

let db;
const user = "00000000-0000-4000-8000-000000000001";
before(async () => {
  db = new PGlite();
  await fakeSupabase(db, { serviceRole: true });
});
after(async () => db?.close());

test("acting as a user sets the role and auth.uid", async () => {
  await actAs(db, user);
  assert.deepEqual(await one(db, "select current_user who, auth.uid()::text uid"), {
    who: "authenticated",
    uid: user,
  });
});

test("acting anonymously clears auth.uid", async () => {
  await actAs(db);
  assert.deepEqual(await one(db, "select current_user who, auth.uid() uid"), {
    who: "anon",
    uid: null,
  });
});

test("acting as the service role clears auth.uid", async () => {
  await asService(db);
  assert.deepEqual(await one(db, "select current_user who, auth.uid() uid"), {
    who: "service_role",
    uid: null,
  });
});

test("storage folders split on slashes", async () => {
  await actAs(db, user);
  assert.deepEqual(await one(db, "select storage.foldername('a/b/c.png') parts"), {
    parts: ["a", "b", "c.png"],
  });
});
