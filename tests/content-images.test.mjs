import assert from "node:assert/strict";
import { test } from "node:test";
import { contentImageUrls } from "../src/lib/club/content-images.ts";

test("only HTTPS images are shown, each once", () => {
  const image = "https://example.com/a.webp";
  assert.deepEqual(
    contentImageUrls({
      images: [image, "http://example.com/b.webp", "javascript:alert(1)", image],
    }),
    [image],
  );
  assert.deepEqual(contentImageUrls({}), []);
});
