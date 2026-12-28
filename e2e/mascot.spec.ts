import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";

test.skip(
  readFileSync("src/components/club/ClubSite.tsx", "utf8").includes(
    "showFloatingJoin: boolean = false",
  ),
  "the mascot is switched off in ClubSite",
);

const phone = { width: 375, height: 812 };
const join = (peek: Locator) => peek.getByRole("link");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("ucas-boot", "1");
    localStorage.setItem("ucas-analytics", "denied");
  });
  await page.route("**/rest/v1/club_settings*", (route) =>
    route.fulfill({ json: [{ id: "public", registration_open: true }] }),
  );
});

async function open(page: Page, path: string) {
  await page.clock.install();
  await page.goto(path);
  return mascot(page);
}

async function mascot(page: Page) {
  await page.clock.resume();
  const link = page.locator(".club-peek");
  await expect(async () => {
    await page.clock.fastForward(61_000);
    await expect(link).toBeAttached({ timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.addStyleTag({
    content: "#club-main > *, .club-site footer > * { visibility: hidden }",
  });
  return link;
}

test("peeks twice, a minute apart, then stays away across pages and reloads", async ({ page }) => {
  test.slow();
  const link = await open(page, "/en/about");
  await expect(link).not.toBeInViewport();

  await page.clock.runFor(2000);
  await expect(link).not.toBeInViewport();
  await page.clock.runFor(2100);
  await expect(link).toBeInViewport({ ratio: 1 });
  await expect(link.locator(".club-join-bubble")).toHaveCSS("opacity", "1");

  await page.clock.runFor(3500);
  await expect(link).not.toBeInViewport();

  await page.clock.runFor(57_000);
  await expect(link).toBeInViewport({ ratio: 1 });
  await page.clock.runFor(3500);
  await expect(link).not.toBeInViewport();

  await page.clock.runFor(180_000);
  await expect(link).not.toBeInViewport();

  await page.reload();
  await mascot(page);
  await page.clock.runFor(10_000);
  await expect(link).not.toBeInViewport();
});

test("stays while hovered", async ({ page }) => {
  const link = await open(page, "/en/about");
  await page.clock.runFor(4100);
  await expect(link).toBeInViewport({ ratio: 1 });

  await link.hover();
  await page.clock.runFor(10_000);
  await expect(link).toBeInViewport({ ratio: 1 });

  await page.mouse.move(600, 100);
  await expect(link).not.toBeInViewport();
});

test("the keyboard brings it in and reaches the join page", async ({ page }) => {
  const link = await open(page, "/en/about");

  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    if (await join(link).evaluate((el) => el === document.activeElement)) break;
  }

  await expect(join(link)).toBeFocused();
  await expect(link).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en\/join$/);
});

test("on a phone in Arabic it is small, sits at the right and reaches the join page", async ({
  page,
}) => {
  await page.setViewportSize(phone);
  const link = await open(page, "/about");
  await page.clock.runFor(4100);
  await expect(link).toBeInViewport({ ratio: 1 });

  const box = (await link.boundingBox())!;
  expect(box.x + box.width / 2).toBeGreaterThan(phone.width / 2);
  expect((await link.locator("img").boundingBox())!.height).toBeLessThanOrEqual(64);
  await expect(join(link)).toHaveAccessibleName("انضم إلينا");

  await link.click();
  await expect(page).toHaveURL(/\/join$/);
});

for (const [name, tag, classes] of [
  ["a button", "button", ""],
  ["a call to action link", "a", "club-sheen"],
] as const)
  test(`waits instead of covering ${name}`, async ({ page }) => {
    await page.setViewportSize(phone);
    const link = await open(page, "/en/about");
    await page.addStyleTag({ content: "#club-main { animation: none !important }" });
    await page.evaluate(
      ([tag, classes]) => {
        const action = document.createElement(tag!);
        action.id = "in-the-way";
        action.className = classes!;
        action.style.cssText =
          "visibility:visible;position:fixed;left:0;bottom:0;width:100%;height:4rem";
        document.getElementById("club-main")!.append(action);
      },
      [tag, classes],
    );
    const inTheWay = (await page.locator("#in-the-way").boundingBox())!;
    expect(inTheWay.y + inTheWay.height).toBe(phone.height);

    await page.clock.runFor(10_000);
    await expect(link).not.toBeInViewport();

    await page.evaluate(() => document.getElementById("in-the-way")!.remove());
    await page.clock.runFor(4100);
    await expect(link).toBeInViewport({ ratio: 1 });
  });

test("waits for the loading screen to leave", async ({ page }) => {
  const link = await open(page, "/en/about");
  await page.evaluate(() => document.documentElement.classList.remove("boot-seen", "booted"));

  await page.clock.runFor(10_000);
  await expect(link).not.toBeInViewport();

  await page.evaluate(() => document.documentElement.classList.add("booted"));
  await page.clock.runFor(4100);
  await expect(link).toBeInViewport({ ratio: 1 });
});

test("sits above the privacy banner on a first visit", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("ucas-analytics"));
  await page.setViewportSize(phone);
  const link = await open(page, "/about");
  await page.clock.runFor(4100);
  await expect(link).toBeInViewport({ ratio: 1 });

  const banner = (await page.locator(".club-notice").boundingBox())!;
  await expect
    .poll(async () => {
      const box = (await link.boundingBox())!;
      return box.y + box.height;
    })
    .toBeLessThanOrEqual(banner.y);
});

test("reduced motion shows a small still tab at the screen edge", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(phone);
  const link = await open(page, "/en/about");

  await expect(link).toBeInViewport({ ratio: 1 });
  const box = (await link.boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.width).toBeLessThanOrEqual(16);
  await expect(link.locator("img")).toBeHidden();

  await page.clock.runFor(120_000);
  await expect(link).toBeInViewport({ ratio: 1 });
  expect((await link.boundingBox())!.y).toBe(box.y);

  await link.click();
  await expect(page).toHaveURL(/\/en\/join$/);
});

for (const [path, name] of [
  ["/about", "إخفاء زر الانضمام"],
  ["/en/about", "Dismiss the join button"],
] as const)
  test(`can be dismissed from the keyboard at ${path} and stays dismissed`, async ({ page }) => {
    await page.setViewportSize(phone);
    const link = await open(page, path);
    const dismiss = link.getByRole("button", { name });

    await dismiss.focus();
    await expect(link).toBeInViewport({ ratio: 1 });
    const box = (await dismiss.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);

    await page.keyboard.press("Enter");
    await expect(link).not.toBeAttached();
    await expect(page.locator("#club-main")).toBeFocused();

    await page.reload();
    await page.clock.fastForward(61_000);
    await page.clock.runFor(10_000);
    await expect(link).not.toBeAttached();
  });

test("waits instead of covering text", async ({ page }) => {
  await page.setViewportSize(phone);
  const link = await open(page, "/en/about");
  await page.addStyleTag({ content: "#club-main { animation: none !important }" });
  await page.evaluate(() => {
    const text = document.createElement("p");
    text.id = "in-the-way";
    text.textContent = "words ".repeat(60);
    text.style.cssText = "position:fixed;left:0;bottom:0;width:100%;margin:0;visibility:visible";
    document.getElementById("club-main")!.append(text);
  });

  await page.clock.runFor(10_000);
  await expect(link).not.toBeInViewport();

  await page.evaluate(() => document.getElementById("in-the-way")!.remove());
  await page.clock.runFor(4100);
  await expect(link).toBeInViewport({ ratio: 1 });
});
