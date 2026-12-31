import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "./helpers/compile.mjs";

// Issue #50: events and news are read and saved through typed columns, not `data`.
const plain = (value) => JSON.parse(JSON.stringify(value));
const api = compile("src/lib/club/public-api.ts");

const eventRow = {
  title: "فعالية",
  title_en: "Event",
  description: "وصف",
  description_en: "Description",
  summary: "ملخص",
  summary_en: "Summary",
  images: ["https://example.org/a.webp"],
  drive_image_urls: ["https://drive.google.com/thumbnail?id=abcdefghij&sz=w2000"],
  date: "2026-11-10",
  status: "upcoming",
  event_time: "18:30",
  duration_minutes: 90,
  event_type: "ورشة",
  event_type_en: "Workshop",
  registration_enabled: true,
  registration_name_enabled: true,
  registration_phone_enabled: false,
  registration_attendance_enabled: true,
  attendee_count: 0,
  campus_branch: "female",
};

const event = {
  title: "فعالية",
  title_en: "Event",
  description: "وصف",
  description_en: "Description",
  summary: "ملخص",
  summary_en: "Summary",
  images: ["https://example.org/a.webp"],
  driveImageUrls: ["https://drive.google.com/thumbnail?id=abcdefghij&sz=w2000"],
  date: "2026-11-10",
  status: "upcoming",
  eventTime: "18:30",
  durationMinutes: 90,
  eventType: "ورشة",
  eventType_en: "Workshop",
  eventRegistration: {
    enabled: true,
    nameEnabled: true,
    phoneEnabled: false,
    attendanceEnabled: true,
  },
  attendeeCount: 0,
  campusBranch: "female",
};

const bare = {
  title: "خبر",
  title_en: "News",
  description: "وصف",
  description_en: "Description",
  date: "2026-11-10",
};

test("an event row becomes the app's event shape", () => {
  assert.deepEqual(plain(api.articleFromRow("events", eventRow)), event);
});

test("null columns stay unset on read, and news always has featured", () => {
  const nulls = {
    ...bare,
    summary: null,
    summary_en: null,
    images: [],
    drive_image_urls: null,
    featured: null,
  };
  const news = api.articleFromRow("news", nulls);
  assert.deepEqual(plain(news), { ...bare, images: [], featured: false });
  assert.ok(!("driveImageUrls" in news) && !("summary" in news));
  assert.equal(api.articleFromRow("news", { ...nulls, featured: true }).featured, true);

  const sparse = api.articleFromRow("events", {
    ...nulls,
    status: "past",
    event_time: null,
    duration_minutes: null,
    event_type: null,
    event_type_en: null,
    registration_enabled: null,
    registration_name_enabled: null,
    registration_phone_enabled: null,
    registration_attendance_enabled: null,
    attendee_count: null,
    campus_branch: null,
  });
  assert.deepEqual(plain(sparse), { ...bare, images: [], status: "past" });
  assert.ok(!("featured" in sparse) && !("eventRegistration" in sparse));
});

test("an event saves as columns and round-trips", () => {
  const row = api.articleToRow("events", {
    ...event,
    presenterName: "قديم",
    people: [],
    publicationStatus: "draft",
  });
  assert.deepEqual(plain(row), eventRow);
  assert.ok(!("data" in row) && !("presenterName" in row) && !("people" in row));
  assert.deepEqual(plain(api.articleFromRow("events", row)), event);
});

test("missing optional fields save as null, so an edit clears them", () => {
  assert.deepEqual(plain(api.articleToRow("news", bare)), {
    ...bare,
    summary: null,
    summary_en: null,
    images: [],
    drive_image_urls: null,
  });
  const row = api.articleToRow("events", { ...bare, status: "past" });
  for (const key of [
    "event_time",
    "duration_minutes",
    "event_type",
    "event_type_en",
    "registration_enabled",
    "registration_name_enabled",
    "registration_phone_enabled",
    "registration_attendance_enabled",
    "attendee_count",
    "campus_branch",
  ])
    assert.equal(row[key], null, key);
});

test("news saves round-trip both featured states and preserve omitted flags", () => {
  for (const featured of [true, false]) {
    const row = api.articleToRow("news", { ...bare, featured });
    assert.equal(row.featured, featured);
    assert.equal(api.articleFromRow("news", row).featured, featured);
  }
  assert.ok(!("featured" in api.articleToRow("news", bare)));
  assert.ok(!("featured" in api.articleToRow("events", { ...bare, featured: true })));
});

test("public reads select columns for events and news, not data", async () => {
  const calls = [];
  const fetcher = async (input) => {
    const url = new URL(input);
    calls.push(url);
    if (url.pathname.endsWith("club_news"))
      return Response.json([{ id: "n1", slug: "n", ...bare, images: [], featured: true }]);
    return Response.json([]);
  };
  const { data } = await compile("src/lib/club/public-api.ts", { fetch: fetcher }).loadPublic(
    fetcher,
  );
  for (const table of ["club_events", "club_news"]) {
    const select = calls.find((url) => url.pathname.endsWith(table)).searchParams.get("select");
    assert.ok(!select.split(",").includes("data"), table);
    assert.ok(select.split(",").includes("title_en"), table);
  }
  const news = calls.find((url) => url.pathname.endsWith("club_news"));
  assert.ok(news.searchParams.get("select").split(",").includes("featured"));
  assert.equal(data.news[0].title_en, "News");
  assert.equal(data.news[0].featured, true);
  assert.equal(data.news[0].slug, "n");
});

test("public reads attach each event's partner ids", async () => {
  const fetcher = async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith("club_events"))
      return Response.json([
        { id: "e1", ...eventRow },
        { id: "e2", ...eventRow },
      ]);
    if (url.pathname.endsWith("club_event_partners"))
      return Response.json([
        { event_id: "e1", partner_id: "p1" },
        { event_id: "e1", partner_id: "p2" },
      ]);
    return Response.json([]);
  };
  const { data } = await compile("src/lib/club/public-api.ts", { fetch: fetcher }).loadPublic(
    fetcher,
  );
  const ids = Object.fromEntries(data.events.map((e) => [e.id, plain(e.partnerIds)]));
  assert.deepEqual(ids, { e1: ["p1", "p2"], e2: [] });
});
