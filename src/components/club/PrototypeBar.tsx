import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";
import "./prototype-bar.css";

export type PrototypeOption = { id: string; ar: string; en: string };

export function PrototypeBar({
  param,
  options,
  value,
  onChange,
  question,
  ar,
}: {
  param: string;
  options: readonly PrototypeOption[];
  value: string;
  onChange: (id: string) => void;
  question: string;
  ar: boolean;
}) {
  const bar = useRef<HTMLElement>(null);
  const current = Math.max(
    0,
    options.findIndex((option) => option.id === value),
  );
  const option = options[current]!;

  useEffect(() => bar.current?.showPopover(), []);

  useEffect(() => {
    const chosen =
      new URLSearchParams(window.location.search).get(param) ?? sessionStorage.getItem(param);
    if (chosen && options.some((each) => each.id === chosen)) onChange(chosen);
  }, [param, options, onChange]);

  const step = (by: number) => {
    const next = options[(current + by + options.length) % options.length]!;
    onChange(next.id);
    sessionStorage.setItem(param, next.id);
    const url = new URL(window.location.href);
    url.searchParams.set(param, next.id);
    window.history.replaceState(window.history.state, "", url);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <section
      ref={bar}
      popover="manual"
      className="proto-bar"
      dir="ltr"
      data-param={param}
      data-choice={option.id}
      aria-label={question}
    >
      <button type="button" onClick={() => step(-1)}>
        <ChevronLeft aria-hidden="true" />
        <span className="sr-only">{ar ? "الخيار السابق" : "Previous option"}</span>
      </button>
      <p dir={ar ? "rtl" : "ltr"} aria-live="polite">
        <span>{question}</span>
        <strong>{ar ? option.ar : option.en}</strong>
      </p>
      <button type="button" onClick={() => step(1)}>
        <ChevronRight aria-hidden="true" />
        <span className="sr-only">{ar ? "الخيار التالي" : "Next option"}</span>
      </button>
    </section>
  );
}
