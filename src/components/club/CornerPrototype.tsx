import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import "./corner-prototype.css";

const options = [
  { id: "square", ar: "مربعة (الحالية)", en: "Square (now)" },
  { id: "b24", ar: "B بانحناء 24", en: "B, radius 24" },
  { id: "b18", ar: "B بانحناء 18", en: "B, radius 18" },
  { id: "b12", ar: "B بانحناء 12", en: "B, radius 12" },
  { id: "all", ar: "D. الأربع زوايا", en: "D, all four" },
] as const;

export function CornerPrototype({ ar }: { ar: boolean }) {
  const [current, setCurrent] = useState(0);
  const bar = useRef<HTMLElement>(null);

  useEffect(() => bar.current?.showPopover(), []);

  useEffect(() => {
    const chosen = new URLSearchParams(window.location.search).get("corners");
    const index = options.findIndex((option) => option.id === chosen);
    if (index > 0) setCurrent(index);
  }, []);

  const show = (index: number) => {
    const next = (index + options.length) % options.length;
    setCurrent(next);
    const url = new URL(window.location.href);
    url.searchParams.set("corners", (options[next] ?? options[0]).id);
    window.history.replaceState(window.history.state, "", url);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft") show(current - 1);
      if (event.key === "ArrowRight") show(current + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const option = options[current] ?? options[0];

  return (
    <section
      ref={bar}
      popover="manual"
      className="corner-bar"
      dir="ltr"
      data-corners={option.id}
      aria-label={ar ? "تجربة زوايا البطاقة" : "Card corner trial"}
    >
      <button type="button" onClick={() => show(current - 1)}>
        <ChevronLeft aria-hidden="true" />
        <span className="sr-only">{ar ? "الخيار السابق" : "Previous option"}</span>
      </button>
      <p dir={ar ? "rtl" : "ltr"} aria-live="polite">
        <span>{ar ? "هلا: أي زوايا للبطاقة؟" : "Hala: which card corners?"}</span>
        <strong>{ar ? option.ar : option.en}</strong>
      </p>
      <button type="button" onClick={() => show(current + 1)}>
        <ChevronRight aria-hidden="true" />
        <span className="sr-only">{ar ? "الخيار التالي" : "Next option"}</span>
      </button>
    </section>
  );
}
