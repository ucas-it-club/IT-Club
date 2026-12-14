import assert from "node:assert/strict";
import { after, test } from "node:test";
import { close, load } from "./helpers/render.mjs";

after(close);

const { homeEvents, storyEvents, storyMark } = await load("/src/lib/club/story-slider.ts");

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

test("the slider shows Upcoming and Running Events, soonest first, and no Past Event", () => {
  const { story, archive } = storyEvents(
    [later, oldPast, soon, latestPast, running, endedUpcoming],
    now,
  );
  assert.deepEqual(ids(story), ["running", "soon", "later"]);
  assert.deepEqual(ids(archive), ["latest", "ended", "old"]);
});

test("with nothing Upcoming or Running, the three latest Past Events show and leave the archive", () => {
  const older = event("older", "2026-01-01", { status: "past" });
  const { story, archive } = storyEvents([oldPast, latestPast, older, endedUpcoming], now);
  assert.deepEqual(ids(story), ["latest", "ended", "old"]);
  assert.deepEqual(ids(archive), ["older"]);
});

test("with no Events at all, the slider and archive are empty", () => {
  assert.deepEqual(storyEvents([], now), { story: [], archive: [] });
});

test("a Past Event carries the Past mark and an Upcoming one the Upcoming mark", () => {
  assert.equal(storyMark(latestPast, now), "past");
  assert.equal(storyMark(endedUpcoming, now), "past");
  assert.equal(storyMark(soon, now), "upcoming");
});

test("the home page tops the slider up to three Events with the latest Past ones", () => {
  assert.deepEqual(ids(homeEvents([oldPast, soon, latestPast, endedUpcoming], now)), [
    "soon",
    "latest",
    "ended",
  ]);
  assert.deepEqual(ids(homeEvents([oldPast, latestPast], now)), ["latest", "old"]);
  assert.deepEqual(ids(homeEvents([later, soon, running, oldPast], now)), [
    "running",
    "soon",
    "later",
  ]);
});
