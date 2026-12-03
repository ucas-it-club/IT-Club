import assert from "node:assert/strict";
import { test } from "node:test";
import { hoursByCommittee } from "../src/lib/club/contribution-hours.ts";
import { publicPeople } from "../src/lib/club/model.ts";

// Issue #100: Contribution hours per Committee, and what visitors may see.
test("sums hours by each member's committee and skips rows without hours or member", () => {
  const members = [
    { id: "a", committee: "media" },
    { id: "b", committee: "media" },
    { id: "c", committee: "activities" },
  ];
  const totals = hoursByCommittee(
    [
      { memberId: "a", hours: 2.5 },
      { memberId: "b", hours: 1.25 },
      { memberId: "c", hours: 4 },
      { memberId: "c" },
      { hours: 9 },
      { memberId: "deleted", hours: 1 },
    ],
    members,
  );
  assert.deepEqual(Object.fromEntries(totals), { media: 3.75, activities: 4 });
});

test("the public copy keeps shown presenters and organizers without private fields", () => {
  const people = publicPeople([
    { role: "presenter", name: "ضيف", hours: 2, details: "قدّم", proofUrl: "https://x.test" },
    { role: "organizer", name: "منظم", showOnEventPage: false },
    { role: "design", name: "مصمم", showOnEventPage: true },
    { role: "organizer", name: "منظم ظاهر", approvedBy: "admin", showOnEventPage: true },
  ]);
  assert.deepEqual(people, [
    { role: "presenter", name: "ضيف" },
    { role: "organizer", name: "منظم ظاهر", showOnEventPage: true },
  ]);
});
