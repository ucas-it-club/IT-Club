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
    names: ["إنستغرام", "فيسبوك", "لينكدإن"],
  },
  {
    path: "/en/contact",
    lang: "en",
    dir: "ltr",
    heading: "Let’s stay in touch",
    names: ["Instagram", "Facebook", "LinkedIn"],
  },
] as const;

for (const p of pages) {
  test(`${p.path} renders in ${p.lang} (${p.dir})`, async ({ page }) => {
    await page.goto(p.path);

    await expect(page.locator("html")).toHaveAttribute("lang", p.lang);
    await expect(page.locator("html")).toHaveAttribute("dir", p.dir);
    await expect(page.getByRole("heading", { level: 1, name: p.heading })).toBeVisible();
    await headingOnTop(page);
  });

  test(`${p.path} lists each platform as a row named in ${p.lang}, flowing ${p.dir}`, async ({
    page,
  }) => {
    await page.goto(p.path);
    const rows = page.locator(".contact-rows > li");
    for (const [i, name] of p.names.entries()) {
      await expect(rows.nth(i).locator(".contact-row-name")).toHaveText(name);
    }

    const icon = await rows.first().locator("svg").first().boundingBox();
    const name = await rows.first().locator(".contact-row-name").boundingBox();
    expect(icon && name).toBeTruthy();
    if (p.dir === "rtl") expect(icon!.x).toBeGreaterThanOrEqual(name!.x + name!.width);
    else expect(icon!.x + icon!.width).toBeLessThanOrEqual(name!.x);
  });
}

test("rows are plain: no colour bands or boxes, a thin divider, brand colour on the icon only", async ({
  page,
}) => {
  await page.goto("/en/contact");
  const rows = page.locator(".contact-rows > li");
  expect(await rows.count()).toBeGreaterThanOrEqual(3);

  const section = await page.locator(".contact").boundingBox();
  const look = await rows.evaluateAll((items) =>
    items.map((li) => {
      const link = li.querySelector("a")!;
      const svg = li.querySelector("svg")!;
      const ls = getComputedStyle(link);
      return {
        backgrounds: [getComputedStyle(li).backgroundColor, ls.backgroundColor],
        images: [getComputedStyle(li).backgroundImage, ls.backgroundImage],
        borderTop: parseFloat(getComputedStyle(li).borderTopWidth),
        width: li.getBoundingClientRect().width,
        text: ls.color,
        icon: getComputedStyle(svg).color,
      };
    }),
  );

  for (const [i, row] of look.entries()) {
    for (const bg of row.backgrounds) expect(bg).toBe("rgba(0, 0, 0, 0)");
    for (const img of row.images) expect(img).toBe("none");
    expect(row.width).toBeLessThanOrEqual(section!.width + 1);
    if (i > 0) {
      expect(row.borderTop).toBeGreaterThan(0);
      expect(row.borderTop).toBeLessThanOrEqual(1);
    }
  }
  const icons = new Set(look.map((row) => row.icon));
  expect(icons.size).toBe(look.length);
  for (const row of look) expect(row.icon).not.toBe(row.text);
});
