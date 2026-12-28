import { expect, test, type Locator, type Page } from "@playwright/test";

const image = "https://images.test/card.png";
const article = (n: number) => ({
  id: `item-${n}`,
  title: `حدث ${n}`,
  title_en: `Event ${n}`,
  description: "وصف",
  description_en: "Description",
  images: [image],
  date: `2026-0${n}-10`,
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("ucas-boot", "1");
    localStorage.setItem("ucas-analytics", "denied");
  });
  await page.route("**/*.supabase.co/**", (route) => {
    const listed = /club_(events|news)\?/.test(route.request().url());
    return route.fulfill({ json: listed ? [1, 2, 3, 4, 5, 6].map(article) : [] });
  });
  await page.route(image, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"/>',
    }),
  );
});

// The page is rendered on the server with live data; the mocks arrive with the minute refetch.
async function open(page: Page, path: string) {
  await page.clock.install();
  await page.goto(path);
  await expect(async () => {
    await page.clock.fastForward(61_000);
    await expect(page.getByText(/^(Event|حدث) 6$/).first()).toBeAttached({ timeout: 1000 });
  }).toPass();
}

async function expectTargets(targets: Locator) {
  for (const target of await targets.all()) {
    const box = (await target.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
}

// Home swaps to swipe rows below 1024px, so only /events has arrows on a phone.
for (const [path, width] of [
  ["/events", 320],
  ["/events", 390],
  ["/events", 768],
  ["/", 1024],
  ["/en", 1152],
  ["/en", 1280],
  ["/", 1366],
] as const)
  test(`${path} at ${width}px: 44px arrows and dots, clear of the card images`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, path);
    const arrows = page.locator(".hs-side:visible");
    await expect(arrows.first()).toBeVisible();
    await page.locator(".hs-stage").first().scrollIntoViewIfNeeded();

    await expectTargets(arrows);
    await expectTargets(page.locator(".hs-dot:visible"));
    for (const section of await page.locator("section:has(.hs-stage)").all()) {
      await section.locator(".hs-side").first().scrollIntoViewIfNeeded();
      await expect(section.locator(".hs-stage img:visible").first()).toBeVisible();
      // Polled: cards rest a little lower, still transparent, until their reveal has run.
      await expect
        .poll(() =>
          section.evaluate((el) => {
            const boxes = (selector: string) =>
              [...el.querySelectorAll<HTMLElement>(selector)]
                .map((node) => node.getBoundingClientRect())
                .filter((box) => box.width);
            return boxes(".hs-side").some((a) =>
              boxes(".hs-stage img").some(
                (b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom,
              ),
            );
          }),
        )
        .toBe(false);
    }
    for (const control of await page.locator(".hs-side:visible, .hs-dot:visible").all()) {
      const box = (await control.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  });

for (const width of [320, 390])
  test(`header buttons are 44px at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const buttons = page.locator(".club-header-actions > *");
    await expect(buttons).toHaveCount(3);
    await expectTargets(buttons);
  });

for (const path of ["/events", "/contact", "/about", "/en/news", "/en/members"])
  test(`${path} has one header`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator("header")).toHaveCount(1);
  });
