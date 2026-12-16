import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createElement as h } from "react";
import { inStage, pastEdge } from "../src/lib/club/card-slide.ts";
import { club, close, load, render } from "./helpers/render.mjs";

after(close);

test("a card's box is measured from the stage, and its height is left to its image", () => {
  const stage = { left: 100, top: 50, width: 1080, height: 400 };
  const card = { left: 830, top: 250, width: 350, height: 197 };
  assert.deepEqual(inStage(card, stage), { left: "730px", top: "200px", width: "350px" });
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

test("a story card on its own does not stretch across the page", async () => {
  const { HomeNews } = await load("/src/components/club/HomeNews.tsx");
  const news = [{ id: "a", title: "خبر", title_en: "News", date: "2026-03-10" }];
  const markup = await render(h(HomeNews), { data: club({ news }).data });

  assert.match(markup, /class="hs-stage[^"]*max-w-3xl/);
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
  assert.equal(stage.match(/<time/g).length, 1, "only the big card is captioned");
  assert.deepEqual([...stage.matchAll(/data-key="([^"]+)"/g)].map(([, key]) => key).sort(), [
    "a",
    "b",
    "c",
  ]);
});
