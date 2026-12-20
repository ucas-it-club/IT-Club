import { expect, test, type Locator, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("ucas-boot", "1"));
  await page.route("**/rest/v1/**", (route) => {
    if (route.request().method() !== "GET") return route.abort();
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: route.request().url().includes("/club_settings") ? [{ registration_open: true }] : [],
    });
  });
});

async function picker(page: Page, path: string) {
  await page.goto(path);
  // The server render reads live settings, out of page.route's reach. Ask the app to refetch
  // until the mock answers: that also proves React has hydrated before any key or click.
  await expect(async () => {
    const refetch = page.waitForResponse("**/rest/v1/club_settings*", { timeout: 1000 });
    await page.evaluate(() => window.dispatchEvent(new Event("club-data-changed")));
    await refetch;
  }).toPass({ timeout: 60_000 });
  const group = page.getByRole("radiogroup").first();
  await expect(group.getByRole("radio")).toHaveCount(3);
  return group;
}

async function arrow(page: Page, key: string, to: Locator) {
  await page.keyboard.down(key);
  await expect(to).toBeFocused();
  await page.keyboard.up(key);
}

async function boxes(page: Page, path: string) {
  const group = await picker(page, path);
  const radios = group.getByRole("radio");
  const out = [];
  for (let i = 0; i < 3; i++) {
    const row = radios.nth(i).locator("xpath=ancestor::label[1]");
    out.push((await row.boundingBox())!);
  }
  return { group, radios, out };
}

test("desktop shows the three committees side by side in one row", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { radios, out } = await boxes(page, "/en/join");
  await expect(radios.nth(0)).toHaveAccessibleName("Activities");
  await expect(radios.nth(1)).toHaveAccessibleName("Media");
  await expect(radios.nth(2)).toHaveAccessibleName("Public relations");
  expect(new Set(out.map((b) => Math.round(b.y))).size).toBe(1);
  for (const b of out) expect(b.height).toBeLessThan(150);
});

for (const [path, dir] of [
  ["/en/join", "ltr"],
  ["/join", "rtl"],
] as const) {
  test(`phone shows a thin radio list (${dir})`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const { group, out } = await boxes(page, path);
    await expect(page.locator("html")).toHaveAttribute("dir", dir);
    for (let i = 1; i < 3; i++) expect(out[i]!.y).toBeGreaterThan(out[i - 1]!.y);
    for (const b of out) expect(b.height).toBeLessThan(90);
    expect((await group.boundingBox())!.height).toBeLessThan(300);
  });

  test(`keyboard picks a committee (${dir})`, async ({ page }) => {
    const group = await picker(page, path);
    const radios = group.getByRole("radio");
    await radios.first().focus();
    await page.keyboard.press("Space");
    await expect(radios.nth(0)).toHaveAttribute("aria-checked", "true");
    await arrow(page, "ArrowDown", radios.nth(1));
    await expect(radios.nth(1)).toHaveAttribute("aria-checked", "true");
    await expect(radios.nth(0)).toHaveAttribute("aria-checked", "false");
    await arrow(page, dir === "rtl" ? "ArrowLeft" : "ArrowRight", radios.nth(2));
    await expect(radios.nth(2)).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: dir === "rtl" ? "التالي" : "Next" }).click();
    await expect(
      page.getByRole("heading", {
        name:
          dir === "rtl" ? "أي لجنة تريد الانضمام إليها؟" : "Which committee do you want to join?",
      }),
    ).toHaveCount(0);
  });
}
