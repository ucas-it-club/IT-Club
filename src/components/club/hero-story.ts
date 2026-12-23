type G = typeof import("gsap").gsap;

export function hugShift(a: {
  side: "left" | "right";
  inner: number;
  edge: number;
  gap: number;
  slack: number;
  limit: number;
}) {
  if (a.side === "left") {
    const need = a.edge - a.gap - a.inner;
    return need >= -a.slack ? 0 : Math.max(need - a.slack, a.limit);
  }
  const need = a.edge + a.gap - a.inner;
  return need <= a.slack ? 0 : Math.min(need + a.slack, a.limit);
}

type Step = "name" | "who" | "numbers" | "join";

const lines: Record<Step, string> = {
  name: ".bh-word",
  who: ".bh-who .bh-title, .bh-who .bh-text, .bh-who .bh-majors li",
  numbers: ".bh-numbers .bh-facts > div, .bh-numbers .bh-reg",
  join: ".bh-motto span, .bh-actions",
};
const box: Record<Step, string> = {
  name: ".bh-name",
  who: ".bh-who",
  numbers: ".bh-numbers",
  join: ".bh-join",
};
const below = { yPercent: 100, clipPath: "inset(-30% -5% 130% -5%)" };
const shown = { yPercent: 0, clipPath: "inset(-30% -5% -30% -5%)" };
const above = { yPercent: -100, clipPath: "inset(130% -5% -30% -5%)" };

function counts(
  gsap: G,
  node: HTMLElement,
  t: gsap.core.Timeline,
  at: number | string,
  dur: number,
) {
  node.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
    const p = { v: 0 };
    t.fromTo(
      p,
      { v: 0 },
      {
        v: Number(el.dataset["count"]),
        duration: dur,
        ease: "power2.out",
        onUpdate: () => {
          el.textContent = Math.round(p.v).toLocaleString("en-US");
        },
      },
      at,
    );
  });
}

export function buildScrub(gsap: G, node: HTMLElement, tl: gsap.core.Timeline) {
  tl.to(lines.name, { yPercent: -115, duration: 0.5, stagger: 0.08, ease: "power2.in" }, 0.4);

  const seg = (step: Exclude<Step, "name">, enter: number, exit?: number) => {
    tl.set(box[step], { autoAlpha: 1 }, enter).fromTo(
      lines[step],
      below,
      { ...shown, duration: 0.6, stagger: 0.1, ease: "power3.out" },
      enter,
    );
    if (step === "numbers") counts(gsap, node, tl, enter, 0.9);
    if (exit !== undefined)
      tl.to(lines[step], { ...above, duration: 0.5, stagger: 0.05, ease: "power2.in" }, exit).set(
        box[step],
        { autoAlpha: 0 },
        exit + 0.85,
      );
  };

  seg("who", 1.1, 3.2);
  seg("numbers", 3.5, 5.2);
  seg("join", 5.5);
  tl.to(lines.join, { ...above, duration: 0.5, stagger: 0.05, ease: "power2.in" }, 8).set(
    box.join,
    { autoAlpha: 0 },
    8.85,
  );
  tl.fromTo(
    lines.name,
    { yPercent: 115 },
    { yPercent: 0, duration: 0.9, stagger: 0.08, ease: "power3.out", immediateRender: false },
    9.6,
  );
  tl.to({}, { duration: 0 }, 12);
}

let heroClock: (() => number) | undefined;
let heldTime: number | undefined;

export function setHeroClock(clock: (() => number) | undefined) {
  heroClock = clock;
}

export function holdHeroState() {
  heldTime = heroClock?.();
}

export function takeHeldState() {
  const held = heldTime;
  heldTime = undefined;
  return held;
}
