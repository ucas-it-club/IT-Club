import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("ucas-boot", "1"));
});

async function headingOnTop(page: Page) {
  const heading = page.locator("#contact-heading");
  const box = await heading.boundingBox();
  expect(box).not.toBeNull();
  const onTop = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest("#contact-heading") !== null,
    { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 },
  );
  expect(onTop).toBe(true);
}

const pages = [
  {
    path: "/contact",
    lang: "ar",
    dir: "rtl",
    heading: "خلّينا على تواصل",
    action: "راسلنا",
    name: "إنستغرام",
  },
  {
    path: "/en/contact",
    lang: "en",
    dir: "ltr",
    heading: "Let’s stay in touch",
    action: "Message us",
    name: "Instagram",
  },
] as const;

for (const p of pages) {
  test(`${p.path} renders in ${p.lang} (${p.dir})`, async ({ page }) => {
    await page.goto(p.path);

    await expect(page.locator("html")).toHaveAttribute("lang", p.lang);
    await expect(page.locator("html")).toHaveAttribute("dir", p.dir);
    await expect(page.getByRole("heading", { level: 1, name: p.heading })).toBeVisible();
    await headingOnTop(page);

    const rows = page.locator(".contact-row-link");
    expect(await rows.count()).toBeGreaterThanOrEqual(3);

    const first = rows.first();
    await expect(first.locator(".contact-row-name")).toHaveText(p.name);
    await expect(first.locator(".contact-row-action")).toContainText(p.action);
    await expect(first).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const name = await first.locator(".contact-row-name").boundingBox();
    const action = await first.locator(".contact-row-action").boundingBox();
    expect(name && action).toBeTruthy();
    if (p.dir === "rtl") expect(action!.x + action!.width).toBeLessThanOrEqual(name!.x);
    else expect(action!.x).toBeGreaterThanOrEqual(name!.x + name!.width);
  });
}
