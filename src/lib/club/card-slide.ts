type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;
export type Side = "left" | "right";

const timing: KeyframeAnimationOptions = {
  duration: 800,
  easing: "cubic-bezier(0.65, 0, 0.35, 1)",
};

export function inStage(box: Box, stage: Box) {
  return {
    left: `${box.left - stage.left}px`,
    top: `${box.top - stage.top}px`,
    width: `${box.width}px`,
  };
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
  const settle = () => {
    stage.style.height = "";
    for (const el of cards()) {
      el.style.cssText = "";
      delete el.dataset["hsResizing"];
    }
  };
  const stageWas = stage.getBoundingClientRect();
  const before = new Map<string, { box: DOMRect; copy: HTMLElement }>();

  for (const el of cards()) {
    if (!shown(el)) continue;
    before.set(el.dataset["key"]!, {
      box: el.getBoundingClientRect(),
      copy: el.cloneNode(true) as HTMLElement,
    });
  }
  for (const el of cards()) el.getAnimations().forEach((a) => a.cancel());
  settle();

  update();

  const stageBox = stage.getBoundingClientRect();
  const placed = cards()
    .filter(shown)
    .map((el) => ({ el, now: el.getBoundingClientRect() }));
  const done: Promise<unknown>[] = [];
  const to = from === "left" ? "right" : "left";

  stage.style.height = `${stageBox.height}px`;
  for (const { el, now } of placed) {
    const at = inStage(now, stageBox);
    const was = before.get(el.dataset["key"]!);

    Object.assign(el.style, { position: "absolute", gridArea: "auto", ...at });
    if (was && was.box.width !== now.width) el.dataset["hsResizing"] = "";
    const frames = was
      ? [inStage(was.box, stageWas), at]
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
      ...inStage(box, stageWas),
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
      stage.querySelector(":scope > [data-hs-leaving]") ||
      cards().some((el) => el.getAnimations().length)
    )
      return;
    delete stage.dataset["sliding"];
    settle();
  });
}
