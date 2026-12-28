import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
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

const DISMISSED = "ucas-peek-dismissed";

let gone = false;

const dismissedBefore = () => {
  try {
    return gone || localStorage.getItem(DISMISSED) !== null;
  } catch {
    return gone;
  }
};

const neverChanges = () => () => {};

function splashShowing() {
  const { classList } = document.documentElement;
  const booted = classList.contains("booted") || classList.contains("boot-seen");
  return !booted || document.querySelector(".ho") !== null;
}

function coversContent(peek: HTMLElement) {
  const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = peek;
  const under = (box: DOMRect) =>
    box.width > 1 &&
    box.right > left &&
    box.left < left + width &&
    box.bottom > top &&
    box.top < top + height;
  const actions = "#club-main :is(button, [type=submit], .club-action, .club-sheen)";
  if ([...document.querySelectorAll(actions)].some((el) => under(el.getBoundingClientRect())))
    return true;

  const range = document.createRange();
  return [...document.querySelectorAll("#club-main, .club-site footer")].some((root) => {
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const node = texts.currentNode;
      if (!node.textContent?.trim()) continue;
      if (node.parentElement?.checkVisibility?.({ visibilityProperty: true }) === false) continue;
      range.selectNodeContents(node);
      if ([...range.getClientRects()].some(under)) return true;
    }
    return false;
  });
}

export function FloatingJoin({ ar }: { ar: boolean }) {
  const { settings } = useClub();
  const open = applicationsOpen(settings);
  const root = useRef<HTMLDivElement>(null);
  const [out, setOut] = useState(false);
  const stored = useSyncExternalStore(neverChanges, dismissedBefore, () => false);
  const [closed, setClosed] = useState(false);
  const shown = open && !stored && !closed;

  useEffect(() => {
    if (!shown) return;
    let timer: number;
    const wait = (delay: number | null) => {
      if (delay !== null) timer = window.setTimeout(peek, delay);
    };
    const peek = () => {
      if (!root.current || splashShowing() || coversContent(root.current)) return wait(FIRST_MS);
      setOut(true);
      save(afterPeek(saved(), Date.now()));
      timer = window.setTimeout(() => {
        setOut(false);
        wait(nextPeek(saved(), Date.now()));
      }, HOLD_MS);
    };
    wait(nextPeek(saved(), Date.now()));
    const retract = () => {
      if (root.current?.dataset["out"] && coversContent(root.current)) setOut(false);
    };
    window.addEventListener("scroll", retract, { passive: true });

    return () => {
      window.removeEventListener("scroll", retract);
      window.clearTimeout(timer);
      setOut(false);
    };
  }, [shown]);

  if (!shown) return null;

  const dismiss = () => {
    gone = true;
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {}
    setClosed(true);
    document.getElementById("club-main")?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={root}
      data-out={out || undefined}
      className="club-peek fixed start-3 z-30 flex w-20 flex-col items-center sm:start-5 sm:w-24"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label={ar ? "إخفاء زر الانضمام" : "Dismiss the join button"}
        className="club-peek-dismiss grid size-11 shrink-0 cursor-pointer place-items-center self-end rounded-full focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="grid size-6 place-items-center rounded-full border border-border bg-card text-foreground shadow-sm">
          <X size={14} aria-hidden="true" />
        </span>
      </button>
      <Link
        to={hrefOf(ar ? "ar" : "en", "join")}
        aria-label={ar ? "انضم إلينا" : "Join us"}
        className="flex w-full flex-col items-center gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
    </div>
  );
}
