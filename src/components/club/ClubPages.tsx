import { ArrowLeft, CalendarDays, ExternalLink, Users, Github, Linkedin } from "lucide-react";
import { HeroSection } from "@/components/ui/hero-section-4";
import logo from "@/assets/ucas-logo.webp";
import {
  findItem,
  labels,
  local,
  safeUrl,
  type Content,
  type ContentCollection,
} from "@/lib/club/model";
import { eventDisplayStatus } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/google-drive";
import { storyEvents } from "@/lib/club/story-slider";
import { siteName } from "@/lib/club/seo";
import { BracketHero } from "./BracketHero";
import { ClubLink, ContentGrid, Heading, linkClass } from "./ClubContent";
import { EventsPage } from "./EventsPage";
import { NewsPage } from "./NewsPage";
import { TeamPage } from "./TeamPage";
import { PageHero } from "./PageHero";
import { AboutSections } from "./AboutSections";
import { ContentImage } from "./ContentImage";
import { EventDetail } from "./EventDetail";
import { NewsDetail } from "./NewsDetail";
import { HomeNews, HomeStories } from "./HomeNews";
import { HomePhone, HomePhoneClosing } from "./HomePhone";
import { RichText } from "./RichText";
import { useClub } from "./club-context";

export function HomePage() {
  const { lang, data, visitorCount } = useClub();
  const ar = lang === "ar";

  return (
    <>
      <BracketHero />
      <HomePhone />

      <div className="mt-16 space-y-16 max-lg:hidden">
        <HomeStories
          kind="events"
          items={storyEvents(data.events).story}
          title={ar ? "فعاليات النادي" : "Club events"}
          allLabel={ar ? "كل الفعاليات" : "All events"}
          flip
        />
        <HomeNews />
      </div>
      <HomePhoneClosing />
    </>
  );
}

export function AboutPage() {
  return (
    <>
      <PageHero title={["من نحن", "About us"]} />
      <AboutSections />
    </>
  );
}

export function ListingPage({ kind }: { kind: ContentCollection }) {
  const { data } = useClub();
  if (kind === "events") return <EventsPage />;
  if (kind === "news") return <NewsPage />;
  if (kind === "members") return <TeamPage />;

  return (
    <>
      <Heading ar={labels[kind][0]} en={labels[kind][1]} />
      <ContentGrid items={data[kind].filter((item) => item.showOnTeam !== false)} kind={kind} />
    </>
  );
}

export function DetailPage({ kind, id }: { kind: ContentCollection; id: string }) {
  const { data, lang } = useClub();
  const item = findItem(data, kind, id)?.item;
  const ar = lang === "ar";
  if (!item)
    return (
      <>
        <Heading ar="المحتوى غير موجود" en="Content not found" />
        <ClubLink path={kind}>{ar ? "العودة للقائمة" : "Back to list"}</ClubLink>
      </>
    );

  const photo = contentImageUrls(item)[0];
  // News has its own back link inside the card, in place of the breadcrumbs.
  const crumbs = kind !== "news";
  const back = (
    <ClubLink
      path={kind}
      className="club-action group -ms-2 inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-sm font-bold text-primary"
    >
      <ArrowLeft
        className="size-4 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none rtl:-scale-x-100 rtl:group-hover:translate-x-0.5"
        aria-hidden="true"
      />
      {labels[kind][ar ? 0 : 1]}
    </ClubLink>
  );

  return (
    <>
      {crumbs && (
        <nav
          aria-label={ar ? "مسار التنقل" : "Breadcrumb"}
          className="mb-6 text-sm text-muted-foreground"
        >
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <ClubLink path="" className="club-sheen-text">
                {siteName[lang]}
              </ClubLink>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <ClubLink path={kind} className="club-sheen-text">
                {labels[kind][ar ? 0 : 1]}
              </ClubLink>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-foreground">
              {local(item, "title", lang)}
            </li>
          </ol>
        </nav>
      )}
      {kind !== "events" && kind !== "news" && kind !== "members" && (
        <Heading ar={item.title} en={item.title_en} />
      )}
      {kind === "events" ? (
        <EventDetail event={item} lang={lang} />
      ) : kind === "news" ? (
        <NewsDetail news={item} lang={lang} back={back} />
      ) : kind === "members" ? (
        <article className="rounded-[2rem] border border-border bg-card p-6 shadow-card sm:p-10">
          <div className="grid grid-cols-[128px_minmax(0,1fr)] items-start gap-4 sm:grid-cols-[184px_minmax(0,1fr)] sm:gap-6 lg:grid-cols-[232px_minmax(0,1fr)]">
            <img
              src={photo || logo}
              alt={local(item, "title", lang)}
              width={450}
              height={600}
              className={`aspect-[3/4] w-full max-w-[232px] rounded-2xl ${photo ? "image-outline object-cover object-top" : "object-contain bg-brand-gradient-soft p-4"}`}
            />
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-black leading-relaxed sm:text-3xl">
                {local(item, "title", lang)}
              </h1>
              <p className="mt-3 text-base text-muted-foreground">
                {local(item, "role", lang) ||
                  (ar ? "عضو النادي التكنولوجي" : "UCAS IT Club member")}
              </p>
              <RichText
                value={local(item, "description", lang)}
                className="mt-5 text-base leading-loose"
              />
              <div className="mt-6 flex flex-wrap items-center gap-5">
                {(
                  [
                    ["githubUrl", "GitHub", Github],
                    ["linkedinUrl", "LinkedIn", Linkedin],
                  ] as const
                ).map(([key, label, Icon]) =>
                  safeUrl(item[key]) ? (
                    <a
                      key={key}
                      href={safeUrl(item[key])}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 font-bold text-primary"
                    >
                      <Icon size={20} /> {label}
                    </a>
                  ) : null,
                )}
              </div>
            </div>
          </div>
          {item.images
            ?.slice(1)
            .map(safeUrl)
            .filter(Boolean)
            .map((src, i) => (
              <img
                key={`${src}-${i}`}
                src={src}
                alt={local(item, "title", lang)}
                loading="lazy"
                className="image-outline mt-8 max-h-[70vh] w-full rounded-2xl object-contain"
              />
            ))}
        </article>
      ) : (
        <article className="rounded-[2rem] border border-border bg-card p-6 shadow-card sm:p-10">
          {item.date && (
            <time dateTime={item.date} className="text-primary font-bold">
              {item.date}
            </time>
          )}
          {item.role && <p className="font-bold text-primary">{local(item, "role", lang)}</p>}
          <RichText
            value={local(item, "description", lang)}
            className="mt-5 text-base leading-loose text-muted-foreground"
          />
          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            {item.images
              ?.filter((image) => safeUrl(image))
              .map((url, index) => (
                <img
                  key={url}
                  src={url}
                  alt={`${local(item, "title", lang)} — ${index + 1}`}
                  width={800}
                  height={600}
                  loading="lazy"
                  className={`${index === 0 ? "aspect-video sm:col-span-2" : "aspect-video"} image-outline w-full rounded-2xl object-cover`}
                />
              ))}
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            {(
              [
                ["githubUrl", "GitHub"],
                ["linkedinUrl", "LinkedIn"],
              ] as const
            ).map(
              ([key, label]) =>
                safeUrl(item[key]) && (
                  <a
                    key={key}
                    href={safeUrl(item[key])}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClass}
                  >
                    {label}
                    <ExternalLink size={16} />
                  </a>
                ),
            )}
          </div>
        </article>
      )}
      {crumbs && (
        <div className="mt-8">
          <ClubLink path={kind}>{ar ? "العودة للقائمة" : "Back to list"}</ClubLink>
        </div>
      )}
    </>
  );
}
