import assert from "node:assert/strict";
import { after, test } from "node:test";
import { isUnavailableSection } from "../src/lib/club/model.ts";
import { club, close, hrefs, renderPage } from "./helpers/render.mjs";

after(close);

const data = {
  members: [{ id: "member-1" }],
  events: [{ id: "event-1" }],
  news: [],
  partners: [],
};

test("team visibility hides populated team routes while remaining visible by default", () => {
  assert.equal(isUnavailableSection("members", data, { teamVisible: false }), true);
  assert.equal(isUnavailableSection("members", data, { teamVisible: true }), false);
  assert.equal(isUnavailableSection("members", data, {}), false);
  assert.equal(isUnavailableSection("events", data, { teamVisible: false }), false);
  assert.equal(isUnavailableSection("news", data, { teamVisible: false }), true);
});

const member = { id: "member-1", slug: "sara", title: "سارة", title_en: "Sara" };

const teamLinks = async (settings) => {
  const markup = await renderPage("/en/about", club({ members: [member] }, settings));
  const nav = markup.slice(
    markup.indexOf('aria-label="Main navigation"'),
    markup.indexOf("</nav>"),
  );
  const footer = markup.slice(markup.lastIndexOf("<footer"));

  return {
    nav: hrefs(nav).includes("/en/team"),
    footer: hrefs(footer).includes("/en/team"),
  };
};

test("navigation and footer link to the team by default", async () => {
  assert.deepEqual(await teamLinks({}), { nav: true, footer: true });
});

test("navigation and footer drop the team link when the team is hidden", async () => {
  assert.deepEqual(await teamLinks({ teamVisible: false }), { nav: false, footer: false });
});
