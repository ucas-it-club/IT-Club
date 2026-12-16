import assert from "node:assert/strict";
import { after, test } from "node:test";
import { close, load } from "./helpers/render.mjs";

after(close);

const teamGroups = async (members) =>
  (await load("/src/lib/club/team.ts"))
    .teamGroups(members)
    .map((group) => [group.id, group.members.map((member) => member.id)]);

test("the Board comes first in its set order, then Activities, Media and Public relations", async () => {
  const groups = await teamGroups([
    { id: "relations-1", committee: "relations" },
    { id: "media-1", committee: "media" },
    { id: "vice", committee: "administrative", displayOrder: 2 },
    { id: "activities-1", committee: "activities" },
    { id: "president", isFounder: true, committee: "media", displayOrder: 1 },
  ]);

  assert.deepEqual(groups, [
    ["board", ["president", "vice"]],
    ["activities", ["activities-1"]],
    ["media", ["media-1"]],
    ["relations", ["relations-1"]],
  ]);
});

test("a Member hidden from the Team page is in no group, and an empty group is left out", async () => {
  const groups = await teamGroups([
    { id: "hidden", committee: "media", showOnTeam: false },
    { id: "shown", committee: "activities" },
  ]);

  assert.deepEqual(groups, [["activities", ["shown"]]]);
});

test("a Member with no Committee is listed at the end instead of disappearing", async () => {
  const groups = await teamGroups([
    { id: "new" },
    { id: "old", committee: "something-else" },
    { id: "odd", committee: "constructor" },
    { id: "media-1", committee: "media" },
  ]);

  assert.deepEqual(groups, [
    ["media", ["media-1"]],
    ["others", ["new", "old", "odd"]],
  ]);
});
