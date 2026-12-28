import assert from "node:assert/strict";
import { createElement as h } from "react";
import { after, test } from "node:test";
import { club, close, load, render, renderPage } from "./helpers/render.mjs";

after(close);

const forms = (markup) => [...markup.matchAll(/<form\b[^>]*>/g)].map(([tag]) => tag);

const registration = {
  slug: "event-55555555-5555-4555-8555-555555555555",
  title: "ورشة جيت",
  state: "open",
  questions: [{ id: "q", kind: "student_id", label: "الرقم الجامعي", required: true }],
};

test("a public form never puts answers in the address if sent before JavaScript", async () => {
  const { FormFields } = await load("/src/components/club/FormPage.tsx");
  const pages = {
    join: await renderPage("/join", club({}, { registrationOpen: true })),
    feedback: await renderPage("/feedback"),
    registration: await render(h(FormFields, { form: registration })),
  };

  for (const [name, markup] of Object.entries(pages)) {
    const tags = forms(markup);

    assert.ok(tags.length, name);
    for (const tag of tags) assert.match(tag, /method="post"/, name);
  }
});
