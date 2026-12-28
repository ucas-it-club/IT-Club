import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase } from "./helpers/supabase-fake.mjs";
import { close, load, render, text } from "./helpers/render.mjs";

after(close);

test("visitors receive only members on the Team page, admins receive all", async () => {
  const db = new PGlite();
  const owner = "00000000-0000-4000-8000-000000000401";
  const names = async (from = "club_members") =>
    (await db.query(`select title_en from ${from} order by title_en`)).rows.map((r) => r.title_en);
  try {
    await fakeSupabase(db);
    await migrate(db);
    await db.query("insert into auth.users(id) values ($1)", [owner]);
    await db.query(
      "insert into club_admins(id,name,email,role) values ($1,'Owner','o@example.invalid','super_admin')",
      [owner],
    );
    await actAs(db, owner);
    await db.exec(`
      insert into club_members(title,title_en,description,description_en,committee,is_founder,show_on_team)
      values('عضو','Shown','وصف','About','media',false,true),
        ('عضو','Unlisted','وصف','About','media',false,false);
    `);
    assert.deepEqual(await names(), ["Shown", "Unlisted"]);
    await actAs(db, null);
    assert.deepEqual(await names(), ["Shown"]);
  } finally {
    await db.close();
  }
});

test("the admin screens see the admin member list, not the public one", async () => {
  const { AdminMembers } = await load("/src/components/club/admin/AdminMembers.tsx");
  const { adminMembersKey } = await load("/src/lib/club/admin-queries.ts");
  const { useClub } = await load("/src/components/club/club-context.ts");
  const client = new QueryClient();
  client.setQueryData(adminMembersKey, {
    data: { members: [{ id: "1", title_en: "Unlisted" }] },
  });
  const Names = () => useClub().data.members.map((member) => member.title_en);
  const markup = await render(h(QueryClientProvider, { client }, h(AdminMembers, null, h(Names))), {
    data: { members: [{ id: "2", title_en: "Public" }] },
  });
  assert.match(text(markup), /Unlisted/);
  assert.doesNotMatch(text(markup), /Public/);
  client.clear();
});
