import assert from "node:assert/strict";
import { test } from "node:test";
import { countOf } from "../src/lib/club/arabic-count.ts";

const event = {
  one: "فعالية واحدة",
  two: "فعاليتان",
  few: "فعاليات",
  many: "فعاليةً",
  other: "فعالية",
};

test("Arabic counts agree with the noun", () => {
  assert.equal(countOf(1, event), "فعالية واحدة");
  assert.equal(countOf(2, event), "فعاليتان");
  assert.equal(countOf(7, event), "7 فعاليات");
  assert.equal(countOf(11, event), "11 فعاليةً");
  assert.equal(countOf(41, event), "41 فعاليةً");
  assert.equal(countOf(100, event), "100 فعالية");
});
