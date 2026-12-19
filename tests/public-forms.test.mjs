import assert from "node:assert/strict";
import { createElement as h } from "react";
import { after, test } from "node:test";
import { club, close, load, render, renderPage } from "./helpers/render.mjs";

after(close);

const forms = (markup) => [...markup.matchAll(/<form\b[^>]*>/g)].map(([tag]) => tag);

const event = {
  id: "55555555-5555-4555-8555-555555555555",
  title: "ورشة جيت",
  date: "2099-05-10",
  status: "upcoming",
  eventRegistration: { enabled: true, nameEnabled: true },
};

test("a public form never puts answers in the address if sent before JavaScript", async () => {
  const { EventRegistrationForm } = await load("/src/components/club/EventRegistrationForm.tsx");
  const pages = {
    join: await renderPage("/join", club({}, { registrationOpen: true })),
    feedback: await renderPage("/feedback"),
    registration: await render(h(EventRegistrationForm, { event })),
  };

  for (const [name, markup] of Object.entries(pages)) {
    const tags = forms(markup);

    assert.ok(tags.length, name);
    for (const tag of tags) assert.match(tag, /method="post"/, name);
  }
});
