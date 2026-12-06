import { useEffect, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { dateParts, eventDisplayStatus } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/google-drive";
import { local, type Content } from "@/lib/club/model";
import { itemPage } from "@/lib/club/paths";
import { useClub } from "./club-context";
import { ClubLink } from "./ClubContent";
import { ContentImage } from "./ContentImage";
import { Reveal } from "./Reveal";
import { slideCards } from "@/lib/club/card-slide";

export function topNews(news: Content[]) {
  return [...news]
    .sort(
      (a, b) =>
        Number(b.featured === true) - Number(a.featured === true) ||
        (b.date || "").localeCompare(a.date || ""),
    )
    .slice(0, 5);
}

export function topEvents(events: Content[]) {
  const now = new Date();
  const byDate = (a: Content, b: Content) => (a.date || "").localeCompare(b.date || "");
  const upcoming = events.filter((e) => eventDisplayStatus(e, now) !== "past").sort(byDate);
  const past = events
    .filter((e) => eventDisplayStatus(e, now) === "past")
    .sort(byDate)
    .reverse();
  return [...upcoming, ...past].slice(0, Math.max(5, upcoming.length));
}

export function HomeNews() {
  const { lang, data } = useClub();
  const ar = lang === "ar";

  return (
    <HomeStories
      kind="news"
      items={topNews(data.news)}
      title={ar ? "من أخبار النادي" : "Club news"}
      allLabel={ar ? "كل الأخبار" : "All news"}
      period={6}
    />
  );
}

export function HomeStories({
  kind,
  items,
  title,
  allLabel,
  period = 5,
  single = false,
  flip = false,
}: {
  kind: "news" | "events";
  items: Content[];
  title: string;
  allLabel?: string;
  period?: number;
  single?: boolean;
  flip?: boolean;
}) {
  const { lang } = useClub();
  const ar = lang === "ar";
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const root = useRef<HTMLElement>(null);
  const [start, setStart] = useState(0);
  const [hold, setHold] = useState(false);
  const [inView, setInView] = useState(false);
  const [seen, setSeen] = useState(false);
  const n = items.length;

  useEffect(() => {
    const node = root.current;

    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(!!entry?.isIntersecting);
      if (entry?.isIntersecting) setSeen(true);
    });

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  if (!n) return null;

  const bigOnLeft = ar ? flip : !flip;
  const [next, prev] = ar ? ["التالي", "السابق"] : ["Next", "Previous"];
  const go = (to: number, back = false) => {
    const update = () => flushSync(() => setStart(((to % n) + n) % n));
    const stage = root.current?.querySelector<HTMLElement>(".hs-stage");

    if (!stage || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return update();
    slideCards(stage, update, bigOnLeft !== back ? "left" : "right");
  };
  const order = items.map((_, i) => items[(start - i + n) % n]!);

  return (
    <section
      ref={root}
      className={single ? "mx-auto mb-12 max-w-3xl" : "mt-16"}
      aria-labelledby={allLabel ? `home-${kind}` : undefined}
      aria-label={allLabel ? undefined : title}
      data-paused={hold || !inView ? "" : undefined}
      style={{ "--hs-period": `${period}s` } as CSSProperties}
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      {allLabel && (
        <Reveal>
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
            <h2 id={`home-${kind}`} className="club-rule text-2xl font-black">
              {title}
            </h2>
            <ClubLink
              path={kind}
              className="inline-flex items-center gap-2 text-sm font-bold text-primary"
            >
              {allLabel}
              <Arrow size={16} aria-hidden="true" />
            </ClubLink>
          </div>
        </Reveal>
      )}
      <Reveal className="relative">
        <div
          className={`hs-stage relative grid items-start gap-4 ${n > 1 && !single ? `lg:grid-rows-[auto_1fr] ${flip ? "lg:grid-cols-[calc((100%_-_2.78rem)/3)_1fr]" : "lg:grid-cols-[1fr_calc((100%_-_2.78rem)/3)]"}` : ""}`}
        >
          {order.map((item, i) => (
            <div
              key={item.id}
              className={
                i === 0
                  ? `lg:row-span-2 ${flip ? "lg:col-start-2 lg:row-start-1" : ""}`
                  : i < 3 && !single
                    ? `hidden lg:block ${flip ? "lg:col-start-1" : ""}`
                    : "hidden"
              }
              data-key={item.id}
            >
              <Story item={item} kind={kind} lead={i === 0} hero={single} eager={seen} />
            </div>
          ))}
        </div>
        {n > 1 && (
          <>
            <button
              type="button"
              className={`hs-btn hs-side left-3 ${single ? "md:-left-20" : "min-[85rem]:-left-20"}`}
              onClick={() => (bigOnLeft ? go(start + 1) : go(start - 1, true))}
              aria-label={bigOnLeft ? next : prev}
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`hs-btn hs-side right-3 ${single ? "md:-right-20" : "min-[85rem]:-right-20"}`}
              onClick={() => (bigOnLeft ? go(start - 1, true) : go(start + 1))}
              aria-label={bigOnLeft ? prev : next}
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </>
        )}
      </Reveal>
      {n > 1 && (
        <div className="mt-3 flex items-center justify-center" role="group" aria-label={title}>
          {items.map((item, k) => (
            <button
              key={item.id}
              type="button"
              className="hs-dot"
              data-on={k === start ? "" : undefined}
              aria-current={k === start}
              aria-label={local(item, "title", lang)}
              onClick={() => go(k, k < start)}
            >
              <span>
                {k === start && (
                  <span key={start} className="hs-fill" onAnimationEnd={() => go(start + 1)} />
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function Story({
  item,
  lead = false,
  kind = "news",
  eager = false,
  hero = false,
}: {
  item: Content;
  lead?: boolean;
  hero?: boolean;
  kind?: "news" | "events";
  eager?: boolean;
}) {
  const { lang, data } = useClub();
  const ar = lang === "ar";
  const title = local(item, "title", lang);
  const date = dateParts(item.date, lang);
  const upcoming = kind === "events" && eventDisplayStatus(item, new Date()) === "upcoming";

  return (
    <ClubLink
      path={itemPage(kind, item, data)}
      className="group relative block overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <ContentImage
        src={contentImageUrls(item)[0]}
        alt={title}
        lang={lang}
        loading={eager ? "eager" : "lazy"}
        className="block aspect-video w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-hover:scale-[1.03]"
      />
      {upcoming && (
        <span className="absolute top-2 start-2 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground">
          {ar ? "قادمة" : "Upcoming"}
        </span>
      )}
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t ${hero ? "h-2/3" : "h-1/2"} from-black/75 to-transparent`}
      />
      <span
        className={`absolute inset-x-0 bottom-0 block text-white ${hero ? "p-4 sm:p-6" : "p-3"} [text-shadow:0_1px_6px_rgb(0_0_0/0.6)]`}
      >
        {date && (
          <time
            dateTime={item.date}
            className={`block text-white/85 ${hero ? "text-sm" : "text-[11px]"}`}
          >
            {date.day} {date.month} {date.year}
          </time>
        )}
        <span
          className={`mt-1 block font-extrabold leading-snug ${hero ? "text-base md:text-xl" : lead ? "text-sm" : "text-xs"}`}
        >
          {title}
        </span>
      </span>
    </ClubLink>
  );
}
