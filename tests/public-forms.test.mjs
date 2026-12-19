import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("a public form never puts answers in the address if sent before JavaScript", async () => {
  for (const name of ["CommitteeForm", "EventRegistrationForm", "FeedbackPage", "FormPage"]) {
    const source = await readFile(`src/components/club/${name}.tsx`, "utf8");
    const forms = source.match(/<form\b/g)?.length;

    assert.ok(forms, name);
    assert.equal(source.match(/method="post"/g)?.length, forms, name);
  }
});
