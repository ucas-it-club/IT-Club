import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { club, close, hrefs, load, render, renderPage, text } from "./helpers/render.mjs";

after(close);

const lina = {
  id: "44444444-4444-4444-8444-444444444444",
  slug: "lina-omar",
  title: "لينا عمر",
  title_en: "Lina Omar",
};

const registration = {
  enabled: true,
  nameEnabled: true,
  phoneEnabled: true,
  attendanceEnabled: true,
};

const workshop = {
  id: "55555555-5555-4555-8555-555555555555",
  title: "ورشة جيت",
  title_en: "Git workshop",
  description: "<p>تعلم جيت</p>",
  description_en: "<p>Learn Git from scratch</p>",
  date: "2099-05-10",
  eventTime: "14:30",
  durationMinutes: 90,
  eventType: "ورشة عمل",
  eventType_en: "Workshop",
  status: "upcoming",
  eventRegistration: registration,
  images: ["https://example.com/git.jpg"],
  people: [
    {
      role: "presenter",
      memberId: lina.id,
      name: "لينا عمر",
      name_en: "Lina Omar",
      bio: "مهندسة برمجيات",
      bio_en: "Software engineer",
    },
    { role: "organizer", name: "خالد", name_en: "Khaled" },
  ],
};

const eventPage = (event, url = "/en/events/1") =>
  renderPage(url, club({ events: [event], members: [lina] }));

test("an event page shows its title, description and event information", async () => {
  const markup = await eventPage(workshop);
  const page = text(markup);

  assert.match(markup, /<h1[^>]*>Git workshop<\/h1>/);
  assert.match(page, /Learn Git from scratch/);
  assert.match(page, /Event information/);
  assert.match(page, /May 10, 2099/);
  assert.match(page, /2:30\s?PM/);
  assert.match(page, /1\.5 hours/);
  assert.match(page, /Workshop/);
  assert.match(markup, /<img[^>]*src="https:\/\/example.com\/git.jpg"[^>]*alt="Git workshop"/);
});

test("missing event information reads as to be announced", async () => {
  const page = text(
    await eventPage({
      ...workshop,
      eventTime: undefined,
      durationMinutes: undefined,
      eventType: "",
      eventType_en: "",
      people: [],
    }),
  );

  assert.equal(page.match(/To be announced/g)?.length, 4);
  assert.match(page, /A short presenter bio will be added when available/);
});

test("a single presenter shows a name, bio and link to the member profile", async () => {
  const markup = await eventPage(workshop);
  const page = text(markup);

  assert.match(page, /Event presenter/);
  assert.match(page, /Lina Omar/);
  assert.match(page, /Software engineer/);
  assert.ok(hrefs(markup).includes("/en/team/lina-omar"));
  assert.match(page, /Organized by Khaled/);
});

test("several presenters are each listed, with Arabic names when English is missing", async () => {
  const page = text(
    await eventPage({
      ...workshop,
      people: [
        { role: "presenter", name: "أحمد", name_en: "Ahmad" },
        { role: "presenter", name: "منى" },
      ],
    }),
  );

  assert.match(page, /Event presenters/);
  assert.match(page, /Ahmad/);
  assert.match(page, /منى/);
});

test("an upcoming event with registration offers a register button and hides the form until asked", async () => {
  const markup = await eventPage(workshop);

  assert.match(markup, /<button[^>]*aria-expanded="false"[^>]*>[\s\S]*?Register for the event/);
  assert.doesNotMatch(markup, /<form/);
  assert.doesNotMatch(text(markup), /This event has ended/);
});

test("the admin preview cannot open the real registration form", async () => {
  const { EventDetail } = await load("/src/components/club/EventDetail.tsx");
  const button = async (preview) =>
    (await render(h(EventDetail, { event: workshop, lang: "en", preview }), { lang: "en" })).match(
      /<button[^>]*aria-controls="event-registration-[^>]*>/,
    )[0];

  assert.match(await button(true), / disabled=""/);
  assert.doesNotMatch(await button(false), / disabled=""/);
});

test("an event whose date has passed says it ended once and offers no registration", async () => {
  const markup = await eventPage({ ...workshop, date: "2000-05-10" });
  const page = text(markup);

  assert.match(page, /This event has ended/);
  assert.equal(page.match(/This event has ended/g).length, 1);
  assert.doesNotMatch(page, /Register for the event/);
});

test("an upcoming event that has already ended is listed in the events archive", async () => {
  const markup = await renderPage(
    "/en/events",
    club({
      events: [
        workshop,
        {
          ...workshop,
          id: "66666666-6666-4666-8666-666666666666",
          title_en: "Old workshop",
          date: "2000-05-10",
        },
      ],
    }),
  );
  const main = text(markup.slice(0, markup.lastIndexOf("<footer")));
  const archive = main.slice(main.lastIndexOf("2000"));

  assert.match(archive, /Old workshop/);
  assert.doesNotMatch(archive, /Git workshop/);
});

test("an unknown event shows content not found with a way back to the events", async () => {
  const markup = await eventPage(workshop, "/en/events/7");

  assert.match(text(markup), /Content not found/);
  assert.ok(hrefs(markup).includes("/en/events"));
});

const eventEditor = async (values) => {
  const { eventData } = await load("/src/components/club/admin/event-save.ts");

  return eventData({
    ar: false,
    values: {
      title: "ورشة",
      title_en: "Workshop",
      date: "2099-05-10",
      eventTime: "14:30",
      eventType: "ورشة عمل",
      eventType_en: "Workshop",
      ...values,
    },
    committee: "",
    gender: "male",
    status: "upcoming",
    eventRegistration: registration,
  });
};

test("the event editor takes the duration in hours and stores minutes", async () => {
  assert.equal((await eventEditor({ durationHours: "1.5" })).data.durationMinutes, 90);
  assert.equal((await eventEditor({ durationHours: "0.25" })).data.durationMinutes, 15);
});

test("the event editor refuses a duration over 24 hours", async () => {
  assert.match((await eventEditor({ durationHours: "25" })).error, /between 0.25 and 24 hours/);
});

test("an Arabic event page writes its date and figures with English digits", async () => {
  const page = text(await eventPage(workshop, "/events/1"));

  assert.match(page, /10 مايو 2099/);
  assert.match(page, /2:30\s*م/);
  assert.match(page, /1\.5 ساعة/);
  assert.doesNotMatch(page, /[٠-٩]|أيار/);
});
