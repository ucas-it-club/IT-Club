import assert from "node:assert/strict";
import { test } from "node:test";
import { countOf, nouns } from "../src/lib/club/count.ts";

test("Arabic counts agree with the noun", () => {
  const cases = [
    [1, "فعالية واحدة", "عضو واحد"],
    [2, "فعاليتان", "عضوان"],
    [7, "7 فعاليات", "7 أعضاء"],
    [11, "11 فعاليةً", "11 عضوًا"],
    [41, "41 فعاليةً", "41 عضوًا"],
    [100, "100 فعالية", "100 عضو"],
  ];
  for (const [n, event, member] of cases) {
    assert.equal(countOf(n, "ar", nouns.event), event);
    assert.equal(countOf(n, "ar", nouns.member), member);
  }
});

test("English counts use the singular only for one", () => {
  assert.equal(countOf(1, "en", nouns.member), "1 member");
  assert.equal(countOf(0, "en", nouns.event), "0 events");
  assert.equal(countOf(9, "en", nouns.member), "9 members");
});
