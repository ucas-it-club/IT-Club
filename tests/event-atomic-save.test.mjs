import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { migrate } from "./helpers/migrations.mjs";
import { actAs, fakeSupabase, one } from "./helpers/supabase-fake.mjs";
import { close, load } from "./helpers/render.mjs";

const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const managers = { super_admin: id(1), editor: id(2), events_editor: id(3) };
const others = {
  media_editor: id(4),
  partnerships_editor: id(5),
  communications_editor: id(6),
  outsider: id(7),
  anon: null,
};
let db, partner, existing;

const event = (extra = {}) => ({
  title: "فعالية",
  title_en: "Workshop",
  description: "تفاصيل",
  description_en: "Details",
  summary: null,
  summary_en: null,
  images: [],
  date: "2099-05-10",
  status: "upcoming",
  event_time: "10:00",
  duration_minutes: 60,
  event_type: "ورشة",
  event_type_en: "Workshop",
  registration_enabled: true,
  registration_name_enabled: true,
  registration_phone_enabled: true,
  registration_attendance_enabled: false,
  attendee_count: null,
  campus_branch: "both",
  slug: null,
  ...extra,
});
const guest = (n) => ({ role: "presenter", name: "Guest " + n, bio: "A short bio" });

const save = async (target, row = event(), people = [guest(1)], partners = [partner]) =>
  (
    await db.query("select public.club_save_event($1, $2, $3, $4) id", [
      target,
      JSON.stringify(row),
      JSON.stringify(people),
      partners,
    ])
  ).rows[0].id;

async function snapshot() {
  await db.exec("reset role");
  const all = async (sql) => (await db.query(sql)).rows;
  return {
    events: await all("select * from club_events order by id"),
    people: await all("select * from club_event_people order by id"),
    partners: await all("select * from club_event_partners order by event_id, partner_id"),
    forms: await all("select * from club_forms order by id"),
    slugs: await all("select * from club_private.content_slugs order by slug"),
  };
}

before(async () => {
  db = new PGlite();
  await fakeSupabase(db, { serviceRole: true });
  await migrate(db);
  for (const [role, user] of Object.entries({ ...managers, ...others })) {
    if (!user) continue;
    await db.query("insert into auth.users(id) values($1)", [user]);
    if (role !== "outsider")
      await db.query("insert into club_admins values($1,$2,$3,$4)", [
        user,
        role,
        role + "@example.invalid",
        role,
      ]);
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [managers.super_admin]);
  partner = (
    await one(
      db,
      `insert into club_partners(title, title_en, description, description_en)
       values ('شريك','Partner','وصف','About') returning id`,
    )
  ).id;
});
after(async () => {
  await close();
  await db.close();
});
beforeEach(async () => {
  await actAs(db, managers.super_admin);
  existing = await save(null);
});

test("a new and an edited event save their people and partners", async () => {
  const created = await save(null, event({ title_en: "New" }), [guest(1), guest(2)]);
  await save(existing, event({ title_en: "Edited" }), [guest(3)], []);
  const { events, people, partners } = await snapshot();
  const names = (eventId) =>
    people
      .filter((p) => p.event_id === eventId)
      .map((p) => p.name)
      .sort();
  assert.deepEqual(names(created), ["Guest 1", "Guest 2"]);
  assert.deepEqual(names(existing), ["Guest 3"]);
  assert.equal(events.find((e) => e.id === existing).title_en, "Edited");
  assert.equal(partners.filter((p) => p.event_id === created).length, 1);
  assert.equal(partners.filter((p) => p.event_id === existing).length, 0);
});

const failures = {
  event: [event({ duration_minutes: -1 }), [guest(9)], undefined, /check constraint/],
  people: [
    event({ title_en: "Changed" }),
    [1, 2, 3, 4, 5, 6, 7].map(guest),
    undefined,
    /At most 6/,
  ],
  partners: [event({ title_en: "Changed" }), [guest(9)], [id(9)], /foreign key/],
};
for (const [part, [row, people, partners, error]] of Object.entries(failures))
  test(`a failure in the ${part} leaves a new and an edited event as before`, async () => {
    const before = await snapshot();
    for (const target of [null, existing]) {
      await actAs(db, managers.events_editor);
      await assert.rejects(() => save(target, row, people, partners), error);
    }
    assert.deepEqual(await snapshot(), before);
  });

test("every event manager can create and edit", async () => {
  for (const [role, user] of Object.entries(managers)) {
    await actAs(db, user);
    const created = await save(null, event({ title_en: role }));
    assert.equal(await save(created, event({ title_en: role + " edited" })), created);
  }
});

test("every other role is refused and nothing changes", async () => {
  const before = await snapshot();
  for (const [role, user] of Object.entries(others)) {
    for (const target of [null, existing]) {
      await actAs(db, user);
      await assert.rejects(
        () => save(target, event({ title_en: role })),
        /permission|row-level security|Event access required|Event not found/,
        role,
      );
    }
  }
  assert.deepEqual(await snapshot(), before);
});

test("saving a deleted event fails instead of doing nothing", async () => {
  await assert.rejects(() => save(id(9)), /Event not found/);
});

test("what the admin sends is what the database keeps", async (t) => {
  let body;
  t.mock.method(globalThis, "fetch", async (input, init) => {
    assert.equal(new URL(input).pathname, "/rest/v1/rpc/club_save_event");
    body = JSON.parse(init.body);
    return Response.json(id(9));
  });
  const { saveContent } = await load("/src/lib/club/supabase.ts");
  const content = {
    title: "ورشة",
    title_en: "Sent",
    description: "تفاصيل",
    description_en: "Details",
    summary: "ملخص",
    summary_en: "Summary",
    images: [],
    date: "2099-06-01",
    status: "upcoming",
    eventTime: "11:30",
    durationMinutes: 90,
    eventType: "ورشة",
    eventType_en: "Workshop",
    eventRegistration: {
      enabled: true,
      nameEnabled: true,
      phoneEnabled: false,
      attendanceEnabled: true,
    },
    attendeeCount: 12,
    campusBranch: "female",
  };
  const person = {
    role: "presenter",
    name: "Guest",
    name_en: "Guest en",
    bio: "A short bio",
    bio_en: "Bio en",
    linkedinUrl: "https://example.com/in",
    githubUrl: "https://example.com/gh",
    details: "Gave the talk",
    hours: 2,
    proofUrl: "https://example.com/proof",
    showOnEventPage: true,
  };
  await saveContent("events", content, undefined, "events", "sent-event", {
    people: [person],
    partnerIds: [partner],
  });

  await actAs(db, managers.events_editor);
  const saved = await save(body.target_event, body.event_row, body.people, body.partner_ids);
  await db.exec("reset role");
  const row = await one(db, "select *, date::text as day from club_events where id=$1", [saved]);
  for (const [column, value] of Object.entries(body.event_row))
    assert.deepEqual(column === "date" ? row.day : row[column], value, column);
  assert.equal(Object.keys(body.event_row).length, 20);
  const kept = await one(db, "select * from club_event_people where event_id=$1", [saved]);
  for (const [column, value] of Object.entries(body.people[0]))
    if (column !== "id")
      assert.equal(column === "hours" ? Number(kept[column]) : kept[column], value, column);
});
