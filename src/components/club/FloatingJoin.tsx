import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useClub } from "./club-context";
import { applicationsOpen } from "@/lib/club/model";
import { hrefOf } from "@/lib/club/paths";
import { afterPeek, FIRST_MS, HOLD_MS, nextPeek } from "@/lib/club/mascot-peek";
import mascot from "@/assets/club-mascot.webp";

let memory: string | null = null;

const saved = () => {
  try {
    return sessionStorage.getItem("ucas-peek") ?? memory;
  } catch {
    return memory;
  }
};

const save = (value: string) => {
  memory = value;
  try {
    sessionStorage.setItem("ucas-peek", value);
  } catch {}
};

function splashShowing() {
  const { classList } = document.documentElement;
  const booted = classList.contains("booted") || classList.contains("boot-seen");
  return !booted || document.querySelector(".ho") !== null;
}

function coversAction(peek: HTMLElement) {
  const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = peek;
  return [
    ...document.querySelectorAll(
      "#club-main :is(button, [type=submit], .club-action, .club-sheen)",
    ),
  ].some((action) => {
    const box = action.getBoundingClientRect();
    return (
      box.right > left && box.left < left + width && box.bottom > top && box.top < top + height
    );
  });
}

export function FloatingJoin({ ar }: { ar: boolean }) {
  const { settings } = useClub();
  const open = applicationsOpen(settings);
  const link = useRef<HTMLAnchorElement>(null);
  const [out, setOut] = useState(false);

  useEffect(() => {
    if (!open) return;
    let timer: number;
    const wait = (delay: number | null) => {
      if (delay !== null) timer = window.setTimeout(peek, delay);
    };
    const peek = () => {
      if (!link.current || splashShowing() || coversAction(link.current)) return wait(FIRST_MS);
      setOut(true);
      save(afterPeek(saved(), Date.now()));
      timer = window.setTimeout(() => {
        setOut(false);
        wait(nextPeek(saved(), Date.now()));
      }, HOLD_MS);
    };
    wait(nextPeek(saved(), Date.now()));

    return () => {
      window.clearTimeout(timer);
      setOut(false);
    };
  }, [open]);

  if (!open) return null;

  return (
    <Link
      ref={link}
      to={hrefOf(ar ? "ar" : "en", "join")}
      aria-label={ar ? "انضم إلينا" : "Join us"}
      data-out={out || undefined}
      className="club-peek fixed start-3 z-30 flex w-20 flex-col items-center gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:start-5 sm:w-24"
    >
      <span className="club-join-bubble" dir={ar ? "rtl" : "ltr"}>
        {ar ? "انضم إلينا" : "Join us"}
      </span>
      <img
        src={mascot}
        alt=""
        width={301}
        height={472}
        className="h-16 w-auto object-contain sm:h-28"
        style={{ transform: ar ? "none" : "scaleX(-1)" }}
      />
    </Link>
  );
}
