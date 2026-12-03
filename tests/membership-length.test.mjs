import assert from "node:assert/strict";
import { test } from "node:test";
import { membershipLength } from "../src/lib/club/model.ts";

// Issue #96: membership length, counted from the join date.
test("counts whole years and months from the join date to today", () => {
  assert.deepEqual(membershipLength("2025-10-01", "2026-12-03"), { years: 1, months: 2 });
  assert.deepEqual(membershipLength("2025-10-01", "2025-10-01"), { years: 0, months: 0 });
  assert.deepEqual(membershipLength("2024-12-15", "2026-12-14"), { years: 1, months: 11 });
  // A month is complete only once its day comes round; Jan 31 to Feb 28 is not yet one.
  assert.deepEqual(membershipLength("2026-01-31", "2026-02-28"), { years: 0, months: 0 });
  assert.deepEqual(membershipLength("2026-01-31", "2026-03-01"), { years: 0, months: 1 });
});

test("no length for a blank, malformed or future join date", () => {
  for (const joined of [undefined, "", "yesterday", "2027-01-01"])
    assert.equal(membershipLength(joined, "2026-12-03"), null, String(joined));
});
