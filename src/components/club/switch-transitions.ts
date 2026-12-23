import type { MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { useRouter } from "@tanstack/react-router";
import { weakDevice } from "@/lib/club/device";
import { otherLangHref } from "@/lib/club/paths";
import { holdHeroState } from "./hero-story";
import "./switch-transitions.css";

type Router = ReturnType<typeof useRouter>;

const anchors = "main :is(h1, h2, h3, p, li, article, section)";
const risers =
  ":is(main, footer) :is(h2, h3, p, li, figure), main nav, .club-header-surface > div, .club-status > div, .club-notice > div";
const unrisen = '.page-title, .bh-row, .bh[data-mode="live"]';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const onScreen = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
};
const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "ease";

function layoutTop(el: Element) {
  let top = -window.scrollY;
  for (let at = el as HTMLElement | null; at; at = at.offsetParent as HTMLElement | null)
    top += at.offsetTop;
  return top;
}

function readingPlace() {
  const all = [...document.querySelectorAll(anchors)];
  const index = all.findIndex((el) => layoutTop(el) >= 0);
  const found = all[index];
  const top = found ? layoutTop(found) : 0;
  const y = window.scrollY;

  return () => {
    const el = document.querySelectorAll(anchors)[index];
    const next = y === 0 || !el ? y : window.scrollY + layoutTop(el) - top;
    window.scrollTo({ top: next, behavior: "instant" });
  };
}

function bracketParts() {
  const title = document.querySelector(".page-title");

  if (title && onScreen(title)) {
    const [left, right] = title.querySelectorAll("img");
    return { box: title, left, right, words: [...title.querySelectorAll("h1")] };
  }
  const row = document.querySelector(".bh-row");

  if (!row || !onScreen(row)) return undefined;
  return {
    box: row,
    left: row.querySelector(".bh-arm-left"),
    right: row.querySelector(".bh-arm-right"),
    words: [...document.querySelectorAll(".bh-name, .bh-panel")],
  };
}

function brackets(closing: boolean, duration: number, delay = 0) {
  const parts = bracketParts();

  if (!parts?.left || !parts.right) return [];
  const { box, left, right, words } = parts;
  const bounds = box.getBoundingClientRect();
  const mid = bounds.left + bounds.width / 2;
  const easing = token("--ease-in-out");
  const move = (el: Element, open: Keyframe, shut: Keyframe) =>
    el.animate(closing ? [open, shut] : [shut, open], { duration, delay, easing, fill: "both" });
  const slide = (el: Element, by: number) =>
    move(el, { translate: "0px" }, { translate: `${by}px` });

  return [
    slide(left, mid - left.getBoundingClientRect().right),
    slide(right, mid - right.getBoundingClientRect().left),
    ...words.map((word) =>
      move(
        word,
        { clipPath: "inset(-30% -5%)", opacity: getComputedStyle(word).opacity },
        { clipPath: "inset(-30% 50%)", opacity: 0 },
      ),
    ),
  ];
}

function rise(out: boolean) {
  const all = [...document.querySelectorAll(risers)].filter(
    (el) => !el.closest(unrisen) && onScreen(el),
  );
  const outermost = all.filter((el) => !all.some((other) => other !== el && other.contains(el)));
  const easing = token(out ? "--ease-in" : "--ease-out");
  const at = { opacity: 1, translate: "0 0px" };
  const away = { opacity: 0, translate: `0 ${out ? -12 : 12}px` };

  return outermost.map((el) => {
    const top = Math.max(0, el.getBoundingClientRect().top);
    const band = Math.min(2, Math.floor((3 * top) / window.innerHeight));

    return el.animate(out ? [at, away] : [away, at], {
      duration: out ? 150 : 300,
      delay: out ? 0 : band * 50,
      easing,
      fill: "both",
    });
  });
}

const finished = (list: Animation[]) => Promise.all(list.map((a) => a.finished));

const instant = () =>
  !document.startViewTransition ||
  weakDevice() ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let busy = false;

function exclusive(task: () => Promise<unknown>) {
  if (busy) return;
  busy = true;
  void task()
    .catch(() => undefined)
    .finally(() => (busy = false));
}

export function switchTheme(toggle: () => void) {
  const html = document.documentElement;

  if (instant()) {
    html.dataset["vt"] = "theme";
    toggle();
    requestAnimationFrame(() => requestAnimationFrame(() => delete html.dataset["vt"]));
    return;
  }
  exclusive(async () => {
    html.dataset["vt"] = "theme";
    try {
      await document.startViewTransition(() => flushSync(toggle)).finished;
    } finally {
      delete html.dataset["vt"];
    }
  });
}

async function swapLanguage(router: Router, href: string, dir: string) {
  const restore = readingPlace();
  holdHeroState();

  await router.navigate({ to: href, resetScroll: false, viewTransition: false });
  for (let i = 0; i < 100; i++) {
    if (document.querySelector(".club-site")?.getAttribute("dir") === dir) break;
    await wait(20);
  }
  for (let i = 0; i < 100 && document.querySelector(".bh:not([data-ready])"); i++) await wait(20);
  await document.fonts.ready;
  restore();
}

async function animateLanguage(router: Router, href: string, dir: string) {
  const html = document.documentElement;
  const sample = dir === "ltr" ? "Aa" : "\u0627";
  const warming = Promise.all([
    router.preloadRoute({ to: href }),
    document.fonts.load("900 1em Cairo", sample),
    document.fonts.load("400 1em Cairo", sample),
  ]).catch(() => undefined);
  const closing = brackets(true, 200);
  const leaving = rise(true);
  let arriving: Animation[] = [];

  try {
    await Promise.all([finished([...closing, ...leaving]), Promise.race([warming, wait(600)])]);
    html.dataset["vt"] = "language";
    const transition = document.startViewTransition(async () => {
      await swapLanguage(router, href, dir);
      [...closing, ...leaving].forEach((a) => a.cancel());
      arriving = [...brackets(false, 300, 60), ...rise(false)];
      arriving.forEach((a) => a.pause());
    });
    await transition.ready;
    arriving.forEach((a) => a.play());
    await Promise.all([transition.finished, finished(arriving)]);
  } finally {
    [...closing, ...leaving, ...arriving].forEach((a) => a.cancel());
    delete html.dataset["vt"];
  }
}

export function switchLanguage(event: MouseEvent, router: Router, pathname: string) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();

  const href = otherLangHref(pathname);
  const dir = href === "/en" || href.startsWith("/en/") ? "ltr" : "rtl";
  exclusive(() =>
    instant() ? swapLanguage(router, href, dir) : animateLanguage(router, href, dir),
  );
}
