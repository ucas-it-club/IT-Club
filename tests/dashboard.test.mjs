import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applicationSummary,
  dayKey,
  weeklySeries,
  shiftDay,
  upcoming,
  resolvePage,
} from "../src/lib/club/dashboard.ts";

test("Dashboard dates use Gaza local time and preserve calendar dates across month and year boundaries", () => {
  assert.equal(dayKey("2026-12-31T22:30:00.000Z"), "2027-01-01");
  assert.equal(dayKey("2026-12-31"), "2026-12-31");
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDay("2024-03-01", -1), "2024-02-29");
  assert.equal(dayKey("invalid"), "");
  assert.equal(dayKey("2026-12-31 23:59"), "2026-12-31");
});

test("Dashboard counts a complete week, compares the previous one and never divides by zero", () => {
  const series = weeklySeries(
    { "2026-12-19": 2, "2026-12-20": 2, "2026-12-26": 1, "2026-12-27": 7 },
    "2026-12-26",
  );
  assert.deepEqual(series.values, [2, 0, 0, 0, 0, 0, 1]);
  assert.equal(series.total, 3);
  assert.equal(series.change, 50);
  assert.equal(weeklySeries({}, "2026-12-26").change, null);
});

test("Weekly application totals count older pages and discard applicant details", async () => {
  const sample = [
    { submittedAt: "2026-12-26T06:00Z", fullName: "Private" },
    { submittedAt: "2026-12-26T04:00Z" },
    { submittedAt: "2026-12-12T10:10Z" },
  ];
  const offsets = [];
  const result = await applicationSummary("2026-12-26", async (offset) => {
    offsets.push(offset);
    return { applications: sample.slice(offset, offset + 1), total: 3 };
  });
  assert.deepEqual(offsets, [0, 1, 2]);
  assert.deepEqual(result, { counts: { "2026-12-26": 2 }, total: 3 });
  await assert.rejects(
    applicationSummary("2026-12-26", async () => ({ applications: [], total: 3 })),
  );
});

test("Agenda includes the next seven days only, in order, without mutating the input", () => {
  const events = [
    { date: "2027-01-02" },
    { date: "2026-12-27" },
    { date: "2026-12-26" },
    { date: "2027-01-03" },
    {},
  ];
  assert.deepEqual(
    upcoming(events, "2026-12-26").map((x) => x.date),
    ["2026-12-27", "2027-01-02"],
  );
  assert.equal(events[0].date, "2027-01-02");
});

test("Direct hash links do not create tabs for an unauthorized editor", () => {
  const tabs = [["dashboard"], ["events"]];
  for (const hash of ["settings", "admins", "news", "constructor", "unknown", ""])
    assert.equal(resolvePage(hash, tabs), "dashboard");
  assert.equal(resolvePage("events", tabs), "events");
  assert.equal(resolvePage("calendar", tabs), "calendar");
});
