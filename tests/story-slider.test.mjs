import assert from "node:assert/strict";
import { after, test } from "node:test";
import { close, load } from "./helpers/render.mjs";

after(close);

const { storyEvents, storyMark } = await load("/src/lib/club/story-slider.ts");

const now = new Date("2026-10-06T09:00:00Z");
const event = (id, date, extra = {}) => ({
  id,
  title: id,
  description: "",
  images: [],
  date,
  status: "upcoming",
  ...extra,
});
const ids = (list) => list.map((e) => e.id);

const oldPast = event("old", "2026-03-01", { status: "past" });
const latestPast = event("latest", "2026-09-20", { status: "past" });
const endedUpcoming = event("ended", "2026-08-01");
const running = event("running", "2026-10-06", { eventTime: "11:00", durationMinutes: 120 });
const soon = event("soon", "2026-10-10");
const later = event("later", "2026-12-01");

test("the slider shows Upcoming and Running Events soonest first, and no Past Event once there are six", () => {
  const more = ["2026-12-02", "2026-12-03", "2026-12-04"].map((date) => event(date, date));
  const { story, archive } = storyEvents(
    [later, oldPast, soon, latestPast, running, endedUpcoming, ...more],
    now,
  );
  assert.deepEqual(ids(story), ["running", "soon", "later", ...ids(more)]);
  assert.deepEqual(ids(archive), ["latest", "ended", "old"]);
});

test("the slider fills up to six cards with the latest Past Events, which stay in the archive", () => {
  const older = event("older", "2026-01-01", { status: "past" });
  const more = ["2025-04-01", "2025-03-01", "2025-02-01"].map((date) =>
    event(date, date, { status: "past" }),
  );
  const none = storyEvents([oldPast, latestPast, older, endedUpcoming, ...more], now);
  assert.deepEqual(ids(none.story), [
    "latest",
    "ended",
    "old",
    "older",
    "2025-04-01",
    "2025-03-01",
  ]);
  assert.deepEqual(ids(none.archive), ["latest", "ended", "old", "older", ...ids(more)]);
  const one = storyEvents([oldPast, latestPast, soon], now);
  assert.deepEqual(ids(one.story), ["soon", "latest", "old"]);
  assert.deepEqual(ids(one.archive), ["latest", "old"]);
});

test("with no Events at all, the slider and archive are empty", () => {
  assert.deepEqual(storyEvents([], now), { story: [], archive: [] });
});

test("a Past Event carries the Past mark and an Upcoming one the Upcoming mark", () => {
  assert.equal(storyMark(latestPast, now), "past");
  assert.equal(storyMark(endedUpcoming, now), "past");
  assert.equal(storyMark(soon, now), "upcoming");
});
