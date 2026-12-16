import assert from "node:assert/strict";
import { after, test } from "node:test";
import { club, close, renderPage } from "./helpers/render.mjs";

after(close);

const page = (url) => renderPage(url, club({ members: [{ id: "member-1" }] }));

test("the time and visitors strip shows on the home page only", async () => {
  assert.match(await page("/"), /club-status/);
  for (const url of ["/en/team", "/about", "/contact"])
    assert.doesNotMatch(await page(url), /club-status/);
});
