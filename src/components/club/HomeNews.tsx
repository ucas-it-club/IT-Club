import { useEffect, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { dateParts } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/google-drive";
import { inLang, local, type Content } from "@/lib/club/model";
import { itemPage } from "@/lib/club/paths";
import { useClub } from "./club-context";
import { ClubLink } from "./ClubContent";
import { ContentImage } from "./ContentImage";
import { Reveal } from "./Reveal";
import { slideCards } from "@/lib/club/card-slide";
import { storyMark } from "@/lib/club/story-slider";

const badges = {
  upcoming: { className: "bg-primary text-primary-foreground", label: ["قادمة", "Upcoming"] },
  past: { className: "bg-black/65 text-white", label: ["سابقة", "Past"] },
} as const;

export function topNews(news: Content[]) {
  return [...news]
    .sort(
      (a, b) =>
        Number(b.featured === true) - Number(a.featured === true) ||
        (b.date || "").localeCompare(a.date || ""),
    )
    .slice(0, 5);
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
  flip = false,
}: {
  kind: "news" | "events";
  items: Content[];
  title: string;
  allLabel?: string;
  period?: number;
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
  const columns = flip
    ? "lg:grid-cols-[calc((100%_-_2.78rem)/3)_1fr]"
    : "lg:grid-cols-[1fr_calc((100%_-_2.78rem)/3)]";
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
      aria-labelledby={`stories-${kind}`}
      data-paused={hold || !inView ? "" : undefined}
      style={{ "--hs-period": `${period}s` } as CSSProperties}
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      <Reveal>
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
          <h2 id={`stories-${kind}`} className="club-rule text-2xl font-black">
            {title}
          </h2>
          {allLabel && (
            <ClubLink
              path={kind}
              className="inline-flex items-center gap-2 text-sm font-bold text-primary"
            >
              {allLabel}
              <Arrow size={16} aria-hidden="true" />
            </ClubLink>
          )}
        </div>
      </Reveal>
      <Reveal className="relative">
        <div
          className={`hs-stage relative grid items-start gap-4 ${n > 1 ? `lg:grid-rows-[auto_1fr] ${columns}` : "mx-auto max-w-3xl"}`}
        >
          {order.map((item, i) => (
            <div
              key={item.id}
              className={
                i === 0
                  ? `lg:row-span-2 ${flip ? "lg:col-start-2 lg:row-start-1" : ""}`
                  : i < 3
                    ? `hidden lg:block ${flip ? "lg:col-start-1" : ""}`
                    : "hidden"
              }
              data-key={item.id}
            >
              <Story item={item} kind={kind} lead={i === 0} eager={seen} />
            </div>
          ))}
        </div>
      </Reveal>
      {n > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2" dir="ltr">
          <button
            type="button"
            className="hs-btn hs-side"
            onClick={() => (bigOnLeft ? go(start + 1) : go(start - 1, true))}
            aria-label={bigOnLeft ? next : prev}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <div
            className="flex items-center"
            dir={ar ? "rtl" : "ltr"}
            role="group"
            aria-label={title}
          >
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
          <button
            type="button"
            className="hs-btn hs-side"
            onClick={() => (bigOnLeft ? go(start - 1, true) : go(start + 1))}
            aria-label={bigOnLeft ? prev : next}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}

function Story({
  item,
  lead,
  kind,
  eager,
}: {
  item: Content;
  lead: boolean;
  kind: "news" | "events";
  eager: boolean;
}) {
  const { lang, data } = useClub();
  const ar = lang === "ar";
  const title = local(item, "title", lang);
  const date = dateParts(item.date, lang);
  const mark = kind === "events" ? storyMark(item) : undefined;

  return (
    <ClubLink
      path={itemPage(kind, item, data)}
      className="image-outline group relative block overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <ContentImage
        src={contentImageUrls(item)[0]}
        alt={lead ? "" : title}
        lang={lang}
        loading={eager ? "eager" : "lazy"}
        className="block aspect-video w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-hover:scale-[1.03]"
      />
      {mark && (
        <span
          className={`absolute top-2 start-2 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badges[mark].className}`}
        >
          {inLang(lang)(badges[mark].label)}
        </span>
      )}
      {lead && (
        <span className="hs-caption absolute inset-0">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 to-transparent"
          />
          <span className="absolute inset-x-0 bottom-0 block p-4 text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.6)] sm:p-6">
            <span className="block text-sm font-extrabold leading-snug md:text-lg">{title}</span>
            {date && (
              <time dateTime={item.date} className="mt-1 block text-xs text-white/70">
                {date.day} {date.month} {date.year}
              </time>
            )}
          </span>
        </span>
      )}
    </ClubLink>
  );
}
