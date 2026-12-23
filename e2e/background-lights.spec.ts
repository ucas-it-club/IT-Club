import { expect, test } from "@playwright/test";

const lights = (elements: Element[]) =>
  elements.map((light) => {
    const box = light.getBoundingClientRect();
    const head = getComputedStyle(light, "::after");
    const horizontal = light.getAttribute("data-axis") === "x";
    const headAtEnd = parseFloat(horizontal ? head.right : head.bottom) < 0;
    const mirrored = getComputedStyle(light).scale.split(" ")[horizontal ? 0 : 1] === "-1";

    return { at: horizontal ? box.x : box.y, points: headAtEnd !== mirrored ? 1 : -1 };
  });

test("every background light travels the way its head points", async ({ page }) => {
  await page.goto("/privacy");
  const dots = page.locator(".club-bg-dot");
  await expect(dots).toHaveCount(6);

  const before = await dots.evaluateAll(lights);
  await page.waitForTimeout(300);
  const after = await dots.evaluateAll(lights);

  const backwards = after.filter(({ at, points }, i) => {
    const moved = at - before[i]!.at;

    return Math.abs(moved) < 200 && Math.sign(moved) !== points;
  });
  expect(backwards).toEqual([]);
});

test("no background light shows with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/privacy");

  for (const dot of await page.locator(".club-bg-dot").all()) await expect(dot).toBeHidden();
});
