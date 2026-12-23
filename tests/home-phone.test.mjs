import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { close, club, hrefs, load, render, renderPage, text } from "./helpers/render.mjs";

after(close);

const top = async (data, settings) => {
  const { HomePhone } = await load("/src/components/club/HomePhone.tsx");

  return render(h(HomePhone), { lang: "en", data: club(data).data, settings });
};

const member = { id: "m1", title: "Sam", titleEn: "Sam", committee: "administrative" };

test("sections with nothing to show are left out", async () => {
  const markup = await top({}, {});

  assert.match(text(markup).replace(/\s+/g, " "), /student-run club/);
  assert.doesNotMatch(text(markup), /Our vision|Board|Club events/);
  assert.deepEqual(hrefs(markup), []);
});

test("the timeline keeps the newest pictured event of each month", async () => {
  const { HomeTimeline } = await load("/src/components/club/HomeTimeline.tsx");
  const event = (id, date) => ({
    id,
    date,
    title: id,
    titleEn: id,
    driveImageUrls: ["https://drive.google.com/file/d/abcdefghij/view"],
  });
  const events = [
    event("older", "2020-05-01"),
    event("newer", "2020-05-20"),
    event("june", "2020-06-02"),
    { id: "bare", date: "2020-07-01", title: "bare", titleEn: "bare" },
  ];
  const markup = await render(h(HomeTimeline), { lang: "en", data: club({ events }).data });

  assert.match(text(markup), /Since May.*20.*May.*2.*June.*Announced soon/s);
  assert.deepEqual(
    [...markup.matchAll(/<img[^>]*?alt="([^"]*)"/g)].map((match) => match[1]),
    ["newer", "june"],
  );
  assert.doesNotMatch(markup, /bare|July|older/);
});

test("the events row shows each past event once", async () => {
  const past = ["a", "b"].map((id, index) => ({
    id,
    date: `2020-0${index + 1}-01`,
    title: id,
    titleEn: id,
    driveImageUrls: ["https://drive.google.com/file/d/abcdefghij/view"],
  }));
  const markup = await top({ events: past }, {});

  assert.equal(markup.match(/<li /g)?.length, 2);
});

test("a hidden team has no board and no team link", async () => {
  const shown = await top({ members: [member] }, { teamVisible: true });
  const hidden = await top({ members: [member] }, { teamVisible: false });

  assert.match(text(shown), /Board.*Sam/s);
  assert.doesNotMatch(text(hidden), /Board|Sam/);
  assert.ok(!hrefs(hidden).includes("/en/members"));
});

test("the board shows on large screens too, unless the team is hidden", async () => {
  const page = (teamVisible) => renderPage("/en", club({ members: [member] }, { teamVisible }));
  const boards = (markup) => markup.match(/home-board/g)?.length ?? 0;

  assert.equal(boards(await page(true)), 2);
  assert.equal(boards(await page(false)), 0);
});

test("the news row leaves out news with no picture", async () => {
  const news = [{ id: "n1", title: "Bare", titleEn: "Bare" }];
  const markup = await top({ news }, {});

  assert.doesNotMatch(text(markup), /Club news|Bare/);
});
