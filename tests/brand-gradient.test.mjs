import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const cssFiles = [
  "src/styles.css",
  ...readdirSync("src/components/club")
    .filter((name) => name.endsWith(".css"))
    .map((name) => `src/components/club/${name}`),
];

const brandStop = /--brand-(blue|teal|green)|#1864bc|#00a19a|#73bf49|oklch\(0\.8\d? 0\.1[25]/;

function linearGradients(css) {
  const found = [];
  let at = css.indexOf("linear-gradient(");
  while (at !== -1) {
    let depth = 0;
    let end = at + "linear-gradient".length;
    do {
      if (css[end] === "(") depth++;
      if (css[end] === ")") depth--;
      end++;
    } while (depth > 0 && end < css.length);
    const line = css.lastIndexOf("\n", at) + 1;
    found.push({ owner: css.slice(line, at).trim(), body: css.slice(at, end) });
    at = css.indexOf("linear-gradient(", end);
  }
  return found;
}

test("brand ramps are defined once, as --brand-gradient and its text twin", () => {
  const ramps = cssFiles.flatMap((file) =>
    linearGradients(readFileSync(file, "utf8"))
      .filter(({ body }) => brandStop.test(body))
      .map(({ owner }) => `${file}: ${owner}`),
  );

  assert.deepEqual(ramps, [
    "src/styles.css: --brand-gradient:",
    "src/styles.css: --brand-gradient-text:",
  ]);
});
