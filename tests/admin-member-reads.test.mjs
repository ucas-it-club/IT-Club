import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMigration, migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase, one } from "./helpers/supabase-fake.mjs";

test("member and skill reads follow admin membership without changing visitor access", async () => {
  const db = new PGlite();
  const applicant = "00000000-0000-4000-8000-000000000301";
  const owner = "00000000-0000-4000-8000-000000000302";
  const reads = [
    "select email,student_id from club_members",
    "select name_en from club_skills",
    "select level from club_member_skills",
  ];
  async function checkReads(id, expected) {
    await actAs(db, id);
    for (const sql of reads) assert.equal((await db.query(sql)).rows.length, expected, sql);
  }
  async function checkVisitor() {
    await actAs(db, null);
    assert.equal((await one(db, "select title_en from club_members")).title_en, "Member");
    for (const sql of reads) await assert.rejects(db.query(sql), /permission denied/);
    await assert.rejects(db.query("select email from club_members"), /permission denied/);
    await assert.rejects(db.query("select student_id from club_members"), /permission denied/);
  }
  try {
    await fakeSupabase(db);
    await db.exec(
      "alter default privileges in schema public grant all on tables to anon,authenticated",
    );
    await migrate(db, { before: "admin_access_requests" });
    await db.query(
      "insert into auth.users(id,email,email_confirmed_at) values ($1,'itclub@ucas.edu.ps',now()),($2,'applicant@example.org',now())",
      [owner, applicant],
    );
    await db.query(
      "insert into club_admins(id,name,email,role) values ($1,'Owner','itclub@ucas.edu.ps','super_admin')",
      [owner],
    );
    await migrate(db, { from: "admin_access_requests", before: "admin_member_reads" });
    await actAs(db, owner);
    await db.exec(`
      insert into club_members(title,title_en,description,description_en,committee,is_founder,student_id,email)
      values('عضو','Member','وصف','About','media',false,'120230001','member@example.org');
      insert into club_skills(name,name_en) values('تصميم','Design');
      insert into club_member_skills(member_id,skill_id,level)
        select m.id,s.id,'good' from club_members m cross join club_skills s;
    `);
    await checkVisitor();
    await db.exec("reset role");
    await applyMigration(db, "admin_member_reads");
    await checkVisitor();
    await checkReads(applicant, 0);
    const request = await one(
      db,
      "select submit_admin_request('Applicant','0599999999','media','Designer','I design club posters') as id",
    );
    await checkReads(applicant, 0);
    await checkReads(owner, 1);
    await db.query("select review_admin_request($1,'approved','media_editor',null)", [request.id]);
    await checkReads(applicant, 1);
    await db.exec("reset role");
    await db.query("delete from club_admins where id=$1", [applicant]);
    await checkReads(applicant, 0);
  } finally {
    await db.close();
  }
});
