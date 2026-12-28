import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import { brandButtonClass } from "./brand-button-styles";
import { useClub } from "./club-context";
import { hrefOf } from "@/lib/club/paths";
import { motto } from "@/lib/club/motto";
import { applicationsOpen, safeUrl } from "@/lib/club/model";
import bracketLeft from "@/assets/logo/bracket-left.webp";
import bracketRight from "@/assets/logo/bracket-right.webp";
import dotTop from "@/assets/logo/dot-top.webp";
import dotBottom from "@/assets/logo/dot-bottom.webp";
import { HeroOpening } from "./HeroOpening";
import { weakDevice } from "@/lib/club/device";
import { FollowLink } from "./FollowLink";
import { buildScrub, hugShift, setHeroClock, takeHeldState } from "./hero-story";

type Mode = "pending" | "live" | "static";

const committeeIds = ["administrative", "activities", "relations", "media"];

function useFacts() {
  const { lang, data, settings } = useClub();
  const ar = lang === "ar";

  return {
    ar,
    lang,
    members: data.members.length,
    committees: committeeIds.filter((id) => data.members.some((m) => m.committee === id)).length,
    events: data.events.length,
    open: applicationsOpen(settings),
    instagram: safeUrl(settings.instagram),
  };
}

function Arm({ side }: { side: "left" | "right" }) {
  const left = side === "left";

  return (
    <div className={`bh-arm bh-arm-${side}`} aria-hidden="true">
      <img
        src={left ? bracketLeft : bracketRight}
        alt=""
        width={left ? 151 : 148}
        height={left ? 265 : 254}
        className="bh-bracket"
        data-depth={left ? -22 : 22}
        decoding="async"
      />
      <img
        src={left ? dotBottom : dotTop}
        alt=""
        width={left ? 66 : 67}
        height={left ? 65 : 66}
        className="bh-dot"
        data-depth={left ? 36 : -36}
        decoding="async"
      />
    </div>
  );
}

function Actions() {
  const { ar, lang, open, instagram } = useFacts();
  const Arrow = ar ? ArrowLeft : ArrowRight;

  return (
    <div className="bh-actions">
      {open ? (
        <Link to={hrefOf(lang, "join")} className={brandButtonClass("primary", "lg")}>
          {ar ? "انضم إلى النادي" : "Join the club"}
          <Arrow size={20} aria-hidden="true" />
        </Link>
      ) : (
        <FollowLink instagram={instagram} lang={lang} />
      )}
      <Link to={hrefOf(lang, "members")} className={brandButtonClass("outline", "lg")}>
        {ar ? "تعرّف على الفريق" : "Meet the team"}
      </Link>
    </div>
  );
}

export function BracketHero() {
  const { ar, lang, members, committees, events, open } = useFacts();
  const [mode, setMode] = useState<Mode>("pending");
  const [plain, setPlain] = useState(false);
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    setOpening(!document.documentElement.matches(".boot-seen, .booted"));
  }, []);
  const root = useRef<HTMLElement>(null);
  const n = (v: number) => v.toLocaleString("en-US");

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const still = plain || reduced || weakDevice();
    const html = document.documentElement;
    let sbwValue = "";
    let sbwQueued = 0;
    const sbw = () => {
      cancelAnimationFrame(sbwQueued);
      sbwQueued = requestAnimationFrame(() => {
        const next = `${window.innerWidth - html.clientWidth}px`;

        if (next === sbwValue) return;
        sbwValue = next;
        html.style.setProperty("--sbw", next);
      });
    };
    sbw();
    const ro = new ResizeObserver(sbw);
    ro.observe(html);

    const wide = window.matchMedia("(min-width: 1024px)");
    const pick = () => setMode(!still && wide.matches ? "live" : "static");
    pick();
    wide.addEventListener("change", pick);
    setPlain(still);
    if (still) window.__bootDone?.();

    return () => {
      cancelAnimationFrame(sbwQueued);
      ro.disconnect();
      wide.removeEventListener("change", pick);
    };
  }, [plain]);

  useEffect(() => {
    const node = root.current;

    if (!node || mode === "pending") return;

    let dispose = () => {};
    let cancelled = false;

    void (async () => {
      const loaded = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).catch(
        () => null,
      );

      if (cancelled) return;
      if (!loaded) {
        node.dataset["ready"] = "";
        setPlain(true);
        return;
      }
      const [{ gsap }, { ScrollTrigger }] = loaded;
      const held = takeHeldState();
      gsap.registerPlugin(ScrollTrigger);
      const nav = performance.getEntriesByType("navigation")[0] as
        PerformanceNavigationTiming | undefined;

      if (held === undefined && nav?.type === "reload" && window.scrollY > 0)
        window.scrollTo({ top: 0, behavior: "instant" });

      const q = <T extends Element>(sel: string) => gsap.utils.toArray<T>(sel, node);
      q<HTMLElement>("[data-count]").forEach((el) => {
        el.textContent = Number(el.dataset["count"]).toLocaleString("en-US");
      });
      const unseen = getComputedStyle(node.querySelector(".bh-name")!).opacity === "0";
      const ctx = gsap.context((self) => {
        const intro = gsap.timeline({ defaults: { ease: "expo.out" } });

        if (held === undefined && !opening && unseen && window.scrollY < 40) {
          const row = node.querySelector<HTMLElement>(".bh-row")!.getBoundingClientRect();
          const cx = row.left + row.width / 2;
          const cy = row.top + row.height / 2;
          for (const side of ["left", "right"] as const) {
            const bracket = node.querySelector<HTMLElement>(`.bh-arm-${side} .bh-bracket`)!;
            const b = bracket.getBoundingClientRect();
            const sign = side === "left" ? -1 : 1;
            const dx = cx + sign * 0.47 * b.width - (b.left + b.width / 2);
            const dy = cy + sign * 0.3 * b.width - (b.top + b.height / 2);
            const parts = node.querySelectorAll<HTMLElement>(`.bh-arm-${side} img`);
            intro
              .fromTo(
                parts,
                {
                  xPercent: (_: number, el: HTMLElement) => (dx / el.offsetWidth) * 100,
                  yPercent: (_: number, el: HTMLElement) => (dy / el.offsetHeight) * 100,
                  opacity: 0,
                  scale: 0.85,
                },
                { opacity: 1, scale: 1, duration: 0.45, ease: "power2.out" },
                0,
              )
              .to(parts, { xPercent: 0, yPercent: 0, duration: 1.1, ease: "expo.inOut" }, 0.55);
          }
          gsap.set(".bh-word", { yPercent: 115 });
          intro.to(".bh-word", { yPercent: 0, duration: 1.1, stagger: 0.08 }, 1.5);
        }
        intro.from(".bh-cue", { opacity: 0, y: -8, duration: 0.8 }, opening ? 3 : 1.6);

        if (mode !== "live") return;

        q(".bh-dot").forEach((el, i) =>
          gsap.to(el, {
            delay: opening ? 4 : 1.8,
            yPercent: i % 2 ? 14 : -14,
            duration: 2.8 + i * 0.4,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
          }),
        );

        if (window.matchMedia("(pointer: fine)").matches) {
          const layers = q<HTMLElement>("[data-depth]").map((el) => ({
            x: gsap.quickTo(el, "x", { duration: 0.9, ease: "power3.out" }),
            y: gsap.quickTo(el, "y", { duration: 0.9, ease: "power3.out" }),
            depth: Number(el.dataset["depth"]),
          }));
          const move = (e: PointerEvent) => {
            const dx = e.clientX / window.innerWidth - 0.5;
            const dy = e.clientY / window.innerHeight - 0.5;

            for (const l of layers) {
              l.x(dx * l.depth);
              l.y(dy * l.depth);
            }
          };

          window.addEventListener("pointermove", move);
          dispose = () => window.removeEventListener("pointermove", move);
        }

        const stage = node.querySelector<HTMLElement>(".bh-stage")!;
        const left = node.querySelector<HTMLElement>(".bh-arm-left")!;
        const right = node.querySelector<HTMLElement>(".bh-arm-right")!;
        const edge = () => parseFloat(getComputedStyle(stage).paddingInlineStart) || 16;
        const toLeft = () => -Math.max(0, left.offsetLeft - edge());
        const toRight = () =>
          Math.max(0, stage.clientWidth - right.offsetLeft - right.offsetWidth - edge());
        const gap = () =>
          parseFloat(getComputedStyle(node.querySelector(".bh-row")!).columnGap) || 0;
        const hug = (panel: string) => {
          const ink = () => {
            const box = node.querySelector<HTMLElement>(panel);
            const rects = box
              ? [...box.querySelectorAll("li, a, dt")].map((el) => el.getBoundingClientRect())
              : [];
            if (box) {
              const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
              const range = document.createRange();
              while (walk.nextNode()) {
                range.selectNodeContents(walk.currentNode);
                rects.push(...range.getClientRects());
              }
            }
            const shown = rects.filter((r) => r.width);
            const x = stage.getBoundingClientRect().left;
            const mid = stage.clientWidth / 2;
            if (!shown.length) return { start: mid, end: mid };
            return {
              start: Math.min(...shown.map((r) => r.left)) - x,
              end: Math.max(...shown.map((r) => r.right)) - x,
            };
          };
          return {
            left: () =>
              hugShift({
                side: "left",
                inner: left.offsetLeft + left.offsetWidth,
                edge: ink().start,
                gap: gap(),
                slack: gap() / 2,
                limit: toLeft(),
              }),
            right: () =>
              hugShift({
                side: "right",
                inner: right.offsetLeft,
                edge: ink().end,
                gap: gap(),
                slack: gap() / 2,
                limit: toRight(),
              }),
          };
        };
        const arms = (panel: string, at: number, duration: number) => {
          const to = hug(panel);
          tl.to(left, { x: to.left, duration, ease: "power2.inOut" }, at).to(
            right,
            { x: to.right, duration, ease: "power2.inOut" },
            at,
          );
        };

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          delay: held !== undefined ? 0 : opening ? 5 : 4.2,
        });
        tl.to(".bh-cue", { opacity: 0, duration: 0.2 }, 0);
        arms(".bh-who", 0, 1);

        buildScrub(gsap, node, tl);
        arms(".bh-numbers", 3.2, 0.6);
        arms(".bh-join", 5.2, 0.6);
        tl.to(left, { x: 0, duration: 1, ease: "power2.inOut" }, 8.5).to(
          right,
          { x: 0, duration: 1, ease: "power2.inOut" },
          8.5,
        );
        tl.repeat(-1).timeScale(0.65);
        if (held !== undefined) tl.totalTime(held);
        setHeroClock(() => tl.totalTime());
        ScrollTrigger.create({
          trigger: node,
          start: "top bottom",
          end: "bottom top",
          onToggle: (self) => (self.isActive ? tl.play() : tl.pause()),
        });
      }, node);

      node.dataset["ready"] = "";

      dispose = ((prev) => () => {
        prev();
        ctx.revert();
      })(dispose);
    })();

    return () => {
      cancelled = true;
      setHeroClock(undefined);
      dispose();
    };
  }, [mode, opening, ar]);

  const majors = ar
    ? ["تطبيقات الجوال", "ألعاب الجوال", "تطوير الويب", "الوسائط المتعددة"]
    : ["Mobile apps", "Mobile games", "Web", "Multimedia"];

  return (
    <section ref={root} className="bh" data-mode={mode}>
      <div className="bh-track">
        <div className="bh-stage" dir="ltr">
          <div className="bh-row">
            <Arm side="left" />
            <h1 className="bh-name" dir={ar ? "rtl" : "ltr"}>
              {(ar ? ["النادي", "التكنولوجي"] : ["UCAS", "IT", "CLUB"]).map((word) => (
                <span key={word} className="bh-mask">
                  <span className="bh-word">{word}</span>
                </span>
              ))}
            </h1>
            <Arm side="right" />
          </div>

          <div className="bh-panel bh-who" dir={ar ? "rtl" : "ltr"}>
            <h2 className="bh-title">{ar ? "من نحن" : "Who we are"}</h2>
            <p className="bh-text">
              {ar
                ? "نادٍ طلابي في الكلية الجامعية للعلوم التطبيقية، يديره طلبته ويجمع المهتمين بالبرمجة والتصميم والألعاب والوسائط."
                : "A student-run club at the University College of Applied Sciences for everyone working in code, design, games and media."}
            </p>
            <ul className="bh-majors">
              {majors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>

          <div className="bh-panel bh-numbers" dir={ar ? "rtl" : "ltr"}>
            <dl className="bh-facts">
              {(
                [
                  [members, ar ? "عضوًا" : "members"],
                  [committees, ar ? "لجان" : "committees"],
                  [events, ar ? "فعاليات" : "events"],
                ] as const
              ).map(([v, label]) => (
                <div key={label}>
                  <dt data-count={v} style={{ minWidth: `${n(v).length}ch` }}>
                    {n(v)}
                  </dt>
                  <dd>{label}</dd>
                </div>
              ))}
            </dl>
            {open && <p className="bh-reg is-open">{ar ? "التسجيل مفتوح" : "Registration open"}</p>}
          </div>

          <div className="bh-panel bh-join" dir={ar ? "rtl" : "ltr"}>
            <h2 className="bh-motto">
              {motto[ar ? "ar" : "en"].map((w, i) => (
                <span key={w} className={`bh-motto-${i}`}>
                  {w}
                </span>
              ))}
            </h2>
            <Actions />
          </div>

          <ChevronDown className="bh-cue" size={28} aria-hidden="true" />
        </div>
      </div>
      {opening && !plain && mode !== "pending" && <HeroOpening />}
    </section>
  );
}
