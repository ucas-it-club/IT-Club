import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import bracketLeft from "@/assets/logo/bracket-left.webp";
import bracketRight from "@/assets/logo/bracket-right.webp";
import dotTop from "@/assets/logo/dot-top.webp";
import dotBottom from "@/assets/logo/dot-bottom.webp";

const pieces = [
  [
    "left",
    bracketLeft,
    { left: "12.24%", top: "5.99%", width: "39.32%" },
    ".bh-arm-left .bh-bracket",
  ],
  [
    "right",
    bracketRight,
    { left: "49.48%", top: "30.47%", width: "38.54%" },
    ".bh-arm-right .bh-bracket",
  ],
  ["dot-top", dotTop, { left: "66.15%", top: "21.35%", width: "17.45%" }, ".bh-arm-right .bh-dot"],
  [
    "dot-bottom",
    dotBottom,
    { left: "15.89%", top: "65.36%", width: "17.19%" },
    ".bh-arm-left .bh-dot",
  ],
] as const;

function bootGone(html: HTMLElement) {
  return new Promise<void>((resolve) => {
    if (html.classList.contains("booted")) return resolve();
    const mo = new MutationObserver(() => {
      if (html.classList.contains("booted")) {
        mo.disconnect();
        resolve();
      }
    });
    mo.observe(html, { attributes: true, attributeFilter: ["class"] });
  });
}

export function HeroOpening() {
  const root = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const node = root.current;

    if (!node) return;
    const html = document.documentElement;
    html.classList.add("hero-opening");
    html.style.overflow = "hidden";
    const heroPieces = [...document.querySelectorAll<HTMLElement>(".bh-arm img")];
    heroPieces.forEach((el) => (el.style.visibility = "hidden"));
    let cancelled = false;

    const restore = () => {
      heroPieces.forEach((el) => (el.style.visibility = ""));
      html.classList.remove("hero-opening");
      html.style.overflow = "";
    };

    void (async () => {
      const logo = node.querySelector<HTMLElement>(".ho-logo")!;
      const r = document.querySelector("#boot .boot-logo")?.getBoundingClientRect();
      const size =
        r?.width || Math.min(224, Math.max(96, Math.min(innerWidth * 0.28, innerHeight * 0.4)));
      logo.style.width = `${size}px`;
      logo.style.left = `${r?.width ? r.left : (innerWidth - size) / 2}px`;
      logo.style.top = `${r?.width ? r.top : (innerHeight - size) / 2}px`;

      const cx = parseFloat(logo.style.left) + size / 2;
      const cy = parseFloat(logo.style.top) + size / 2;
      const shape = node.querySelector<HTMLElement>(".ho-shape")!;
      const side = size * 1.25;
      Object.assign(shape.style, {
        width: `${side}px`,
        height: `${side}px`,
        left: `${cx - side / 2}px`,
        top: `${cy - side / 2}px`,
        borderWidth: `${size * 0.01}px`,
        transform: "rotate(45deg)",
        opacity: "1",
      });

      window.__bootDone?.();
      await bootGone(html);
      const { gsap } = await import("gsap");

      if (cancelled) return;
      const cover = ((innerWidth + innerHeight) / 2 / (side / Math.SQRT2)) * 1.08;
      const atTop = window.scrollY < 10;
      const tl = gsap.timeline({
        onComplete: () => {
          restore();
          setDone(true);
        },
      });

      gsap.set(shape, { rotation: 45 });
      tl.to(shape, { backgroundColor: "var(--background)", duration: 0.4 }, 0)
        .to(shape, { scale: cover, duration: 0.9, ease: "power3.inOut" }, 0.2)
        .set(".ho-cover", { opacity: 0 }, 1.1);

      for (const [name, , , target] of pieces) {
        const el = node.querySelector<HTMLElement>(`.ho-piece-${name}`)!;
        const to = document.querySelector<HTMLElement>(target)?.getBoundingClientRect();
        const from = el.getBoundingClientRect();
        if (!to || !atTop) {
          tl.to(el, { opacity: 0, duration: 0.4 }, 1.1);
          continue;
        }
        tl.to(
          el,
          {
            x: to.left - from.left,
            y: to.top - from.top,
            scale: to.width / from.width,
            transformOrigin: "0 0",
            duration: 1.1,
            ease: "expo.inOut",
          },
          1.1,
        );
      }
      tl.to(shape, { opacity: 0, duration: 0.6 }, 1.45).fromTo(
        ".bh-word",
        { yPercent: 115 },
        { yPercent: 0, duration: 1, stagger: 0.08, ease: "expo.out" },
        2.0,
      );
    })();

    return () => {
      cancelled = true;
      restore();
    };
  }, []);

  if (done) return null;

  return createPortal(
    <div ref={root} className="ho" aria-hidden="true">
      <div className="ho-cover" />
      <div className="ho-shape" />
      <div className="ho-logo">
        {pieces.map(([name, src, position]) => (
          <img
            key={name}
            src={src}
            alt=""
            className={`ho-piece ho-piece-${name}`}
            style={position}
          />
        ))}
      </div>
    </div>,
    document.body,
  );
}
