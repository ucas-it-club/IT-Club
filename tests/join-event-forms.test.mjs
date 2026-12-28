import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { applyMigration, migrate } from "./helpers/migrations.mjs";
import { actAs, asService, fakeSupabase, one } from "./helpers/supabase-fake.mjs";
import { close, load } from "./helpers/render.mjs";

const migration = "join_and_event_forms";
const joinId = "60000000-0000-4000-8000-000000000000";
const english = "10000000-0000-4000-8000-000000000001",
  off = "10000000-0000-4000-8000-000000000002";
let db, join, model, committees;

const admin = "00000000-0000-4000-8000-000000000001";
const owner = () =>
  db.exec(`reset role; select set_config('request.jwt.claim.sub', '${admin}', false)`);
const addEvent = async (id, extra = {}) => {
  await owner();
  const row = {
    id,
    title_en: "Git workshop",
    description_en: "About Git",
    date: "2099-05-10",
    status: "upcoming",
    registration_enabled: true,
    registration_name_enabled: true,
    registration_phone_enabled: true,
    registration_attendance_enabled: false,
    ...extra,
  };
  const keys = Object.keys(row);
  await db.query(
    `insert into club_events(${keys}) values(${keys.map((_, i) => `$${i + 1}`)})`,
    Object.values(row),
  );
};
const submit = async (slug, answers) => {
  await asService(db);
  await db.query("select public.club_submit_form($1,$2,'','203.0.113.7')", [
    slug,
    JSON.stringify(answers),
  ]);
};
const form = async (id) => {
  await actAs(db, null);
  return (await one(db, "select public.club_event_form($1) f", [id])).f;
};

before(async () => {
  db = new PGlite();
  await fakeSupabase(db, { serviceRole: true });
  await migrate(db, { before: migration });
  await db.exec("grant usage on schema public to service_role");
  await db.query("insert into auth.users(id) values($1)", [admin]);
  await db.query("insert into club_admins values($1,'Owner','o@example.invalid','super_admin')", [
    admin,
  ]);
  await addEvent(english);
  await addEvent(off, { registration_enabled: false });
  await db.exec(`
    alter table club_events disable trigger club_events_audit;
    update club_events set updated_at = '2020-06-01';
    alter table club_events enable trigger club_events_audit;
  `);
  await applyMigration(db, migration);
  join = await load("/src/lib/club/join-form.ts");
  model = await load("/src/lib/club/model.ts");
  ({ committees } = await load("/src/lib/club/committee-forms.ts"));
});
after(async () => {
  await close();
  await db.close();
});
beforeEach(async () => {
  await owner();
  await db.exec(`
    delete from club_form_responses;
    delete from club_private.form_rate;
    insert into club_settings(id, registration_open) values ('public', true)
      on conflict (id) do update set registration_open = true;
  `);
});

const questionsOf = (committee) =>
  committees.find((c) => c.id === committee).steps.flatMap((s) => s.questions);

const application = (committee, extra = {}) => {
  const long = "إجابة طويلة بما يكفي";
  return model.applicationSchema.parse({
    committee,
    fullName: "طالب تجريبي",
    studentId: "120230001",
    whatsapp: "+970599000000",
    email: "test@smail.ucas.edu.ps",
    major: model.majors[0],
    studyYear: "2",
    skillList: ["البرمجة"],
    why: long,
    skills: long,
    contribution: long,
    experience: long,
    hasExperience: "yes",
    roles: [questionsOf(committee).find((q) => q.name === "roles").options[0][1]],
    commitment: "full",
    hours: "2to4",
    lateTask: long,
    outsidePreference: long,
    eventIdea: long,
    workshopPrep: long,
    initiative: long,
    teamIssue: long,
    eventChange: long,
    portfolio: "",
    leadership: "",
    ...extra,
  });
};

test("every option the wizard can send is one the join form accepts", async () => {
  await owner();
  const { rows } = await db.query(
    "select id, options from club_form_questions where form_id = $1 and options is not null",
    [joinId],
  );
  const stored = Object.fromEntries(rows.map((r) => [r.id, r.options]));
  for (const q of committees.flatMap((c) => questionsOf(c.id)).filter((q) => q.options))
    for (const option of q.options) {
      const value = q.name === "roles" ? [option[1]] : option[0];
      const id = join.joinQuestionId(q.name);
      for (const word of [join.joinAnswers({ [q.name]: value })[id]].flat())
        assert.ok(stored[id].includes(word), `${q.name}: ${word}`);
    }
});

test("each join field keeps the question id the migration seeded", async () => {
  const labels = {
    committee: "Committee",
    fullName: "Full name",
    studentId: "Student ID",
    whatsapp: "WhatsApp number",
    email: "University email",
    major: "Major",
    studyYear: "Study year",
    skillList: "Skills",
    skills: "Skill details",
    why: "Why you want to join",
    contribution: "Contribution",
    hasExperience: "Volunteered before",
    experience: "Experience",
    roles: "Preferred areas",
    portfolio: "Portfolio link",
    leadership: "Leadership",
    commitment: "Commitment",
    hours: "Weekly hours",
    lateTask: "Late task",
    outsidePreference: "Outside preferred area",
    eventIdea: "Event idea",
    workshopPrep: "Workshop preparation",
    initiative: "Initiative",
    teamIssue: "Team issue",
    eventChange: "Unexpected change",
  };
  await owner();
  const { rows } = await db.query(
    "select id, label_en from club_form_questions where form_id = $1",
    [joinId],
  );
  assert.equal(rows.length, Object.keys(labels).length);
  for (const { id, label_en } of rows) assert.equal(labels[join.joinFieldOf(id)], label_en, id);
  for (const field of Object.keys(labels))
    assert.equal(join.joinFieldOf(join.joinQuestionId(field)), field);
});

for (const committee of ["activities", "relations", "media"])
  test(`a ${committee} application is stored once per student ID`, async () => {
    const answers = join.joinAnswers(application(committee));
    await submit(join.joinSlug, answers);
    await assert.rejects(submit(join.joinSlug, answers), /form_duplicate/);
  });

test("the join form takes only university email addresses", async () => {
  const answers = join.joinAnswers(application("media"));
  answers[join.joinQuestionId("email")] = "someone@example.com";
  await assert.rejects(submit(join.joinSlug, answers), /form_invalid/);
});

test("a non-university address is refused before the duplicate check", async () => {
  const answers = join.joinAnswers(application("media"));
  await submit(join.joinSlug, answers);
  answers[join.joinQuestionId("email")] = "probe@gmail.com";
  await assert.rejects(submit(join.joinSlug, answers), /form_invalid/);
});

test("Site settings close the join form", async () => {
  await owner();
  await db.exec("update club_settings set registration_open = false");
  await assert.rejects(
    submit(join.joinSlug, join.joinAnswers(application("media"))),
    /form_closed/,
  );
});

test("events with registration on are backfilled from either language, without an edit", async () => {
  await owner();
  const event = await one(db, "select form_slug, updated_at from club_events where id = $1", [
    english,
  ]);
  assert.equal(event.form_slug, `event-${english}`);
  assert.equal(new Date(event.updated_at).getUTCFullYear(), 2020);
  assert.equal(await form(off), null);
  const found = await form(english);
  assert.equal(found.title, "Git workshop");
  assert.deepEqual(
    found.questions.map((q) => q.kind),
    ["short_text", "student_id", "phone"],
  );
});

test("visitors reach an event form only through the event", async () => {
  await actAs(db, null);
  await assert.rejects(db.query("select * from club_forms"), /permission denied/);
});

test("an event form takes one sign-up per student ID", async () => {
  const found = await form(english);
  const [name, student, phone] = found.questions.map((q) => q.id);
  const answers = { [name]: "طالب", [student]: "120230001", [phone]: "+970599000000" };
  await submit(found.slug, answers);
  await assert.rejects(submit(found.slug, answers), /form_duplicate/);
});

test("an event form closes when registration is off, the event ends or it is deleted", async () => {
  const id = "10000000-0000-4000-8000-000000000003";
  await addEvent(id);
  const state = async (change) => {
    await owner();
    await db.exec(`update club_events set ${change} where id = '${id}'`);
    return (await form(id)).state;
  };
  assert.equal(await state("status = 'upcoming'"), "open");
  assert.equal(await state("registration_enabled = false"), "closed");
  assert.equal(await state("registration_enabled = true, status = 'past'"), "closed");
  assert.equal(await state("status = 'upcoming', date = '2000-01-01'"), "closed");
  assert.equal(
    await state(
      "date = (now() at time zone 'Asia/Hebron')::date - 1, event_time = '23:59', duration_minutes = 1440, event_type = 'ورشة'",
    ),
    "open",
  );
  await owner();
  await db.query("delete from club_events where id = $1", [id]);
  const kept = await one(db, "select closes_at from club_forms where slug = $1", [`event-${id}`]);
  assert.ok(kept.closes_at);
});

test("turning registration on later creates the form, and renaming the event renames it", async () => {
  await owner();
  await db.exec(`update club_events set registration_enabled = true where id = '${off}'`);
  await db.exec(`update club_events set title = 'ورشة جيت' where id = '${off}'`);
  assert.equal((await form(off)).title, "ورشة جيت");
});

test("a new event saved with the default settings gets the student ID and phone template", async () => {
  const id = "10000000-0000-4000-8000-000000000004";
  const defaults = model.defaultEventRegistration;
  await addEvent(id, {
    registration_name_enabled: defaults.nameEnabled,
    registration_phone_enabled: defaults.phoneEnabled,
    registration_attendance_enabled: defaults.attendanceEnabled,
  });
  assert.deepEqual(
    (await form(id)).questions.map((q) => q.kind),
    ["student_id", "phone"],
  );
});

const attempts = async (slug, count) => {
  await asService(db);
  for (let i = 0; i < count; i++)
    await db.query("select public.club_form_attempt($1,'203.0.113.7')", [slug]);
};

test("one IP gets 30 join attempts an hour, and more on an event form", async () => {
  await attempts(join.joinSlug, 30);
  await assert.rejects(attempts(join.joinSlug, 1), /form_rate_limited/);
  await attempts(`event-${english}`, 40);
});

test("the API cannot delete the join form or an event form, even after changing its kind", async () => {
  await submit(join.joinSlug, join.joinAnswers(application("media")));
  await actAs(db, admin);
  for (const where of [`id = '${joinId}'`, `slug = 'event-${english}'`]) {
    await assert.rejects(db.query(`delete from club_forms where ${where}`), /form_protected/);
    await assert.rejects(
      db.query(`update club_forms set kind = 'other' where ${where}`),
      /form_protected/,
    );
  }
  await db.query("insert into club_forms(slug,kind,title) values('poll','other','Poll')");
  assert.equal((await db.query("delete from club_forms where slug = 'poll'")).affectedRows, 1);
  await owner();
  assert.equal((await one(db, "select count(*)::int n from club_form_responses")).n, 1);
});
