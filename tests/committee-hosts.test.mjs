import assert from "node:assert/strict";
import { test } from "node:test";
import { compile } from "./helpers/compile.mjs";

const { committeeEntry, default: server } = compile("src/server.ts", {
  require: () => ({}),
});

for (const committee of ["events", "media", "communications", "partnerships"]) {
  test(committee + " opens the localized admin page on the same host", async () => {
    const origin = "https://" + committee + ".ucasit.club";
    for (const [path, target] of [
      ["/", "/admin"],
      ["/en", "/en/admin"],
      ["/en/", "/en/admin"],
    ]) {
      const response = await server.fetch(new Request(origin + path + "?a=1"));
      assert.equal(response.status, 302);
      assert.equal(response.headers.get("location"), origin + target + "?a=1");
      assert.equal(committeeEntry(new Request(origin + target)), undefined);
    }
  });
}

test("public site, previews, unrelated paths and non-navigation requests are unchanged", () => {
  for (const host of [
    "ucasit.club",
    "unknown.ucasit.club",
    "events.ucasit.club.example.org",
    "events.preview.workers.dev",
  ]) {
    assert.equal(committeeEntry(new Request("https://" + host + "/")), undefined);
  }
  const root = "https://events.ucasit.club/";
  assert.equal(committeeEntry(new Request(root + "assets/main.js")), undefined);
  assert.equal(committeeEntry(new Request(root, { method: "POST" })), undefined);
});
