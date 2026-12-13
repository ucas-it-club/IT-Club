import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { flipFrom, pastEdge } from "../src/lib/club/card-slide.ts";
import { club, close, load, render } from "./helpers/render.mjs";

after(close);

test("a card that stays animates from its old box to its new one", () => {
  const was = { left: 100, top: 50, width: 400, height: 225 };
  const now = { left: 600, top: 50, width: 200, height: 112.5 };
  assert.equal(flipFrom(was, now), "translate(-500px, 0px) scale(2, 2)");
});

test("a card that has not moved gets no offset", () => {
  const box = { left: 10, top: 20, width: 300, height: 200 };
  assert.equal(flipFrom(box, box), "translate(0px, 0px) scale(1, 1)");
});

test("a card enters and leaves across the stage's own edges, not the screen's", () => {
  const stage = { left: 100, width: 1080 };
  const big = { left: 100, width: 700 };
  const small = { left: 830, width: 350 };
  // Its right edge lands on the stage's left edge.
  assert.equal(pastEdge("left", big, stage), "translateX(-700px)");
  // Its left edge lands on the stage's right edge.
  assert.equal(pastEdge("right", small, stage), "translateX(350px)");
});

// The slide used View Transitions, whose snapshots sat above the sticky header and stayed
// pinned while the page scrolled (#61). The cards now move in the page itself.
test("home stories animate in the page, not with a view transition", async () => {
  const { HomeNews } = await load("/src/components/club/HomeNews.tsx");
  const news = ["a", "b", "c"].map((id, i) => ({
    id,
    title: `خبر ${id}`,
    title_en: `News ${id}`,
    date: `2026-03-1${i}`,
  }));
  const markup = await render(h(HomeNews), { data: club({ news }).data });

  assert.doesNotMatch(markup, /view-transition/);
  const stage = markup.match(/class="hs-stage[^"]*">([\s\S]*?)<\/div><button/)[1];
  assert.deepEqual([...stage.matchAll(/data-key="([^"]+)"/g)].map(([, key]) => key).sort(), [
    "a",
    "b",
    "c",
  ]);
});
