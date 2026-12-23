import { useEffect } from "react";
import "./scrollbar.css";

const reach = 48;
const linger = 1200;

export function ScrollbarReveal() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const html = document.documentElement;
    let near = false;
    let timer = 0;
    const show = () => {
      window.clearTimeout(timer);
      html.toggleAttribute("data-scrollbar", true);
      if (!near)
        timer = window.setTimeout(() => html.toggleAttribute("data-scrollbar", false), linger);
    };
    const move = (event: PointerEvent) => {
      const was = near;
      near = event.clientX > html.clientWidth - reach;
      if (near || was) show();
    };
    const leave = () => {
      if (!near) return;
      near = false;
      show();
    };

    window.addEventListener("scroll", show, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    html.addEventListener("pointerleave", leave);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", show);
      window.removeEventListener("pointermove", move);
      html.removeEventListener("pointerleave", leave);
      html.removeAttribute("data-scrollbar");
    };
  }, []);

  return null;
}
