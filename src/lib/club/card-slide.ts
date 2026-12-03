type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;
export type Side = "left" | "right";

const timing: KeyframeAnimationOptions = {
  duration: 800,
  easing: "cubic-bezier(0.65, 0, 0.35, 1)",
};

export function flipFrom(was: Box, now: Box) {
  return `translate(${was.left - now.left}px, ${was.top - now.top}px) scale(${was.width / now.width}, ${was.height / now.height})`;
}

export function pastEdge(
  side: Side,
  box: Pick<Box, "left" | "width">,
  stage: Pick<Box, "left" | "width">,
) {
  const dx =
    side === "left" ? stage.left - (box.left + box.width) : stage.left + stage.width - box.left;
  return `translateX(${dx}px)`;
}

const shown = (el: HTMLElement) => el.getClientRects().length > 0;

export function slideCards(stage: HTMLElement, update: () => void, from: Side) {
  const cards = () =>
    [...stage.children].filter((el): el is HTMLElement => !!(el as HTMLElement).dataset["key"]);
  const before = new Map<string, { box: DOMRect; copy: HTMLElement }>();

  for (const el of cards()) {
    if (!shown(el)) continue;
    before.set(el.dataset["key"]!, {
      box: el.getBoundingClientRect(),
      copy: el.cloneNode(true) as HTMLElement,
    });
  }
  for (const el of cards()) el.getAnimations().forEach((a) => a.cancel());

  update();

  const stageBox = stage.getBoundingClientRect();
  const done: Promise<unknown>[] = [];
  const to = from === "left" ? "right" : "left";

  for (const el of cards()) {
    if (!shown(el)) continue;
    const was = before.get(el.dataset["key"]!);
    const now = el.getBoundingClientRect();
    const frames = was
      ? [
          { transformOrigin: "0 0", transform: flipFrom(was.box, now) },
          { transformOrigin: "0 0", transform: "none" },
        ]
      : [{ transform: pastEdge(from, now, stageBox) }, { transform: "none" }];
    done.push(el.animate(frames, timing).finished);
  }

  for (const [key, { box, copy }] of before) {
    if (cards().some((el) => el.dataset["key"] === key && shown(el))) continue;
    copy.removeAttribute("data-key");
    copy.removeAttribute("class");
    copy.dataset["hsLeaving"] = "";
    copy.inert = true;
    copy.setAttribute("aria-hidden", "true");
    Object.assign(copy.style, {
      position: "absolute",
      left: `${box.left - stageBox.left}px`,
      top: `${box.top - stageBox.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
      pointerEvents: "none",
    });
    stage.append(copy);
    const slide = copy.animate(
      [{ transform: "none" }, { transform: pastEdge(to, box, stageBox) }],
      timing,
    );
    done.push(slide.finished.finally(() => copy.remove()));
  }

  stage.dataset["sliding"] = "";
  void Promise.allSettled(done).then(() => {
    if (
      !stage.querySelector(":scope > [data-hs-leaving]") &&
      !cards().some((el) => el.getAnimations().length)
    )
      delete stage.dataset["sliding"];
  });
}
