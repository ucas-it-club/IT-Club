import assert from "node:assert/strict";
import { test } from "node:test";
import { compile } from "./helpers/compile.mjs";

const { nextPeek, afterPeek } = compile("src/lib/club/mascot-peek.ts");

test("a new visit peeks about four seconds after load", () => {
  assert.equal(nextPeek(null, 1000), 4000);
});

test("the second peek comes a minute after the first", () => {
  const saved = afterPeek(null, 10_000);

  assert.equal(nextPeek(saved, 13_400), 56_600);
});

test("a later page load still waits four seconds before the second peek", () => {
  const saved = afterPeek(null, 10_000);

  assert.equal(nextPeek(saved, 500_000), 4000);
});

test("there is no third peek", () => {
  const saved = afterPeek(afterPeek(null, 10_000), 70_000);

  assert.equal(nextPeek(saved, 500_000), null);
});
