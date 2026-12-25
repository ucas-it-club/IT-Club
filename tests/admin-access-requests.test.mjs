import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { applyMigration, migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase, one } from "./helpers/supabase-fake.mjs";

const owner = "00000000-0000-4000-8000-000000000101";
const otherSuper = "00000000-0000-4000-8000-000000000102";
const editor = "00000000-0000-4000-8000-000000000103";
const outsider = "00000000-0000-4000-8000-000000000104";
const ownerEmail = "itclub@ucas.edu.ps";
const bootstrap = readFileSync("supabase/bootstrap-admin.sql", "utf8");
const migration = "admin_access_requests";

async function addUser(db, id, email, role, confirmed = true) {
  await db.query("insert into auth.users (id,email,email_confirmed_at) values ($1,$2,$3)", [
    id,
    email,
    confirmed ? new Date().toISOString() : null,
  ]);

  if (role) {
    await db.query("insert into public.club_admins (id,name,email,role) values ($1,$2,$3,$4)", [
      id,
      "Test Account",
      email,
      role,
    ]);
  }
}

async function isOwner(db, id) {
  await actAs(db, id);
  return (await one(db, "select public.is_club_owner() as owner")).owner;
}

test("Only the confirmed club owner can read admin requests", async () => {
  const db = new PGlite();

  try {
    await fakeSupabase(db);
    await migrate(db);

    await addUser(db, otherSuper, "other@example.invalid", "super_admin");
    assert.equal(await isOwner(db, otherSuper), false);

    await db.exec("reset role");

    assert.equal((await one(db, "select count(*)::int as n from club_private.admin_owner")).n, 0);

    await addUser(db, owner, ownerEmail, null, false);

    await assert.rejects(db.exec(bootstrap), /Confirm the designated club owner email/);

    assert.equal((await one(db, "select count(*)::int as n from club_private.admin_owner")).n, 0);

    await db.query("update auth.users set email_confirmed_at=now() where id=$1", [owner]);

    await db.exec(bootstrap);
    await db.exec(bootstrap);

    assert.equal((await one(db, "select user_id from club_private.admin_owner")).user_id, owner);

    assert.equal(await isOwner(db, owner), true);
    assert.equal(await isOwner(db, otherSuper), false);

    await db.exec("reset role");

    await addUser(db, editor, "editor@example.invalid", "editor");
    await addUser(db, outsider, "outsider@example.invalid", null);

    assert.equal(await isOwner(db, editor), false);
    assert.equal(await isOwner(db, outsider), false);

    await db.exec("reset role");

    await db.query("update public.club_admins set role='editor' where id=$1", [owner]);

    assert.equal(await isOwner(db, owner), false);

    await db.exec("reset role");

    await db.query("update public.club_admins set role='super_admin' where id=$1", [owner]);

    await actAs(db, owner);

    await assert.rejects(db.query("select * from club_private.admin_owner"), /permission denied/);

    await assert.rejects(
      db.query("select club_private.bootstrap_admin_owner()"),
      /permission denied/,
    );

    await actAs(db, null);

    await assert.rejects(db.query("select public.is_club_owner()"), /permission denied/);

    await db.exec("reset role");

    const insert =
      "insert into public.club_admin_requests " +
      "(full_name,email,phone,committee,position_title,reason) " +
      "values ('Synthetic Applicant',$1,'123456789','communications','Editor','Test request for local verification')";

    await db.query(insert, ["request@example.invalid"]);

    await assert.rejects(db.query(insert, ["request@example.invalid"]), /duplicate key/);

    await assert.rejects(
      db.query("update public.club_admin_requests set status='approved'"),
      /admin_request_review_state/,
    );

    await actAs(db, owner);

    assert.equal((await one(db, "select count(*)::int as n from public.club_admin_requests")).n, 1);

    await assert.rejects(db.query(insert, ["another@example.invalid"]), /permission denied/);

    await assert.rejects(
      db.query("update public.club_admin_requests set reason='Changed reason'"),
      /permission denied/,
    );

    await assert.rejects(db.query("delete from public.club_admin_requests"), /permission denied/);

    for (const id of [otherSuper, editor, outsider]) {
      await actAs(db, id);

      assert.equal(
        (await one(db, "select count(*)::int as n from public.club_admin_requests")).n,
        0,
      );

      await assert.rejects(db.query(insert, ["another@example.invalid"]), /permission denied/);

      await assert.rejects(db.query("delete from public.club_admin_requests"), /permission denied/);
    }

    await actAs(db, null);

    await assert.rejects(db.query("select * from public.club_admin_requests"), /permission denied/);

    await assert.rejects(db.query(insert, ["another@example.invalid"]), /permission denied/);

    await db.exec("reset role");

    await db.query("update auth.users set email='former@example.invalid' where id=$1", [owner]);

    await db.query("update auth.users set email=$1 where id=$2", [ownerEmail, otherSuper]);

    await assert.rejects(
      db.query("select club_private.bootstrap_admin_owner()"),
      /already bound to another identity/,
    );

    assert.equal(await isOwner(db, owner), true);
    assert.equal(await isOwner(db, otherSuper), false);

    await db.exec("reset role");

    await assert.rejects(
      db.query("delete from auth.users where id=$1", [owner]),
      /foreign key constraint/,
    );
  } finally {
    await db.close();
  }
});

test("Migration binds an existing confirmed owner", async () => {
  const db = new PGlite();

  try {
    await fakeSupabase(db);
    await migrate(db, { before: migration });

    await addUser(db, owner, ownerEmail, null);
    await db.exec(bootstrap);

    await addUser(db, otherSuper, "other@example.invalid", "super_admin");

    await applyMigration(db, migration);

    assert.equal(await isOwner(db, owner), true);
    assert.equal(await isOwner(db, otherSuper), false);
  } finally {
    await db.close();
  }
});

test("only the owner can approve or reject verified requests", async () => {
  const db = new PGlite();

  try {
    await fakeSupabase(db);
    await migrate(db);

    await addUser(db, owner, ownerEmail, null);
    await db.exec(bootstrap);

    await addUser(db, otherSuper, "other@example.invalid", "super_admin");

    await addUser(db, outsider, "applicant@example.invalid", null);

    const submit =
      "select public.submit_admin_request('Test Applicant','123456789','communications','Editor','I want to join the club') as id";

    const review = "select public.review_admin_request($1,$2,$3,$4)";

    await actAs(db, null);

    await assert.rejects(db.query(submit), /permission denied/);

    await actAs(db, outsider);

    const request = await one(db, submit);

    assert.ok(request.id);

    await assert.rejects(db.query(submit), /duplicate key/);

    await assert.rejects(
      db.query(review, [request.id, "approved", "editor", null]),
      /Owner required/,
    );

    await actAs(db, otherSuper);

    await assert.rejects(
      db.query(review, [request.id, "rejected", null, "Rejected"]),
      /Owner required/,
    );

    await assert.rejects(
      db.query(review, [request.id, "approved", "media_editor", null]),
      /Owner required/,
    );

    await actAs(db, owner);

    await assert.rejects(
      db.query(review, [request.id, "approved", "super_admin", null]),
      /Invalid role/,
    );

    await db.query(review, [request.id, "approved", "communications_editor", null]);

    const approved = await one(
      db,
      "select status, reviewed_by, assigned_role from public.club_admin_requests where id=$1",
      [request.id],
    );

    assert.equal(approved.status, "approved");
    assert.equal(approved.reviewed_by, owner);
    assert.equal(approved.assigned_role, "communications_editor");

    await assert.rejects(
      db.query(review, [request.id, "rejected", null, "Second review"]),
      /Request unavailable/,
    );

    await db.exec("reset role");

    const account = await one(db, "select role from public.club_admins where id=$1", [outsider]);

    assert.equal(account.role, "communications_editor");
  } finally {
    await db.close();
  }
});

test("rejection preserves its reason without granting admin access", async () => {
  const db = new PGlite();

  try {
    await fakeSupabase(db);
    await migrate(db);

    await addUser(db, owner, ownerEmail, null);
    await db.exec(bootstrap);

    await addUser(db, outsider, "applicant@example.invalid", null);

    await actAs(db, outsider);

    const request = await one(
      db,
      "select public.submit_admin_request('Test Applicant','123456789','events','Editor','I want to join the club') as id",
    );

    await actAs(db, owner);

    await db.query(
      "select public.review_admin_request($1,'rejected',null,'Incomplete information')",
      [request.id],
    );

    const result = await one(db, "select * from public.club_admin_requests where id=$1", [
      request.id,
    ]);

    assert.equal(result.status, "rejected");
    assert.equal(result.reviewed_by, owner);
    assert.equal(result.rejection_reason, "Incomplete information");
    assert.equal(result.assigned_role, null);

    await db.exec("reset role");

    const count = await one(db, "select count(*)::int as n from public.club_admins where id=$1", [
      outsider,
    ]);

    assert.equal(count.n, 0);
  } finally {
    await db.close();
  }
});

test("unconfirmed or changed email cannot receive admin access", async () => {
  const db = new PGlite();

  try {
    await fakeSupabase(db);
    await migrate(db);

    await addUser(db, owner, ownerEmail, null);
    await db.exec(bootstrap);

    await addUser(db, outsider, "applicant@example.invalid", null, false);

    const submit =
      "select public.submit_admin_request('Test Applicant','123456789','media','Editor','I want to join the club') as id";

    await actAs(db, outsider);

    await assert.rejects(db.query(submit), /Verified applicant required/);

    await db.exec("reset role");

    await db.query("update auth.users set email_confirmed_at=now() where id=$1", [outsider]);

    await actAs(db, outsider);

    const request = await one(db, submit);

    await db.exec("reset role");

    await db.query("update auth.users set email='changed@example.invalid' where id=$1", [outsider]);

    await actAs(db, owner);

    await assert.rejects(
      db.query("select public.review_admin_request($1,'approved','media_editor',null)", [
        request.id,
      ]),
      /Applicant identity changed/,
    );

    const result = await one(db, "select status from public.club_admin_requests where id=$1", [
      request.id,
    ]);

    assert.equal(result.status, "pending");
  } finally {
    await db.close();
  }
});
