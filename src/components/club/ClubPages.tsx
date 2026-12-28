import { ExternalLink } from "lucide-react";
import { HeroSection } from "@/components/ui/hero-section-4";
import {
  fallbackAttrs,
  findItem,
  labels,
  local,
  safeUrl,
  type Content,
  type ContentCollection,
} from "@/lib/club/model";
import { eventDisplayStatus } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/content-images";
import { storyEvents } from "@/lib/club/story-slider";
import { BracketHero } from "./BracketHero";
import { BackLink, ContentGrid, Heading, linkClass, NotFound, panelPage } from "./ClubContent";
import { MemberDetail } from "./MemberDetail";
import { EventsPage } from "./EventsPage";
import { NewsPage } from "./NewsPage";
import { TeamPage } from "./TeamPage";
import { PageHero } from "./PageHero";
import { AboutSections } from "./AboutSections";
import { ContentImage } from "./ContentImage";
import { EventDetail } from "./EventDetail";
import { NewsDetail } from "./NewsDetail";
import { HomeNews, HomeStories } from "./HomeNews";
import { HomeBoard, HomePhone, HomePhoneClosing } from "./HomePhone";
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
        <HomeBoard />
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
  const back = <BackLink path={kind}>{labels[kind][ar ? 0 : 1]}</BackLink>;
  if (!item) return <NotFound>{ar ? "المحتوى غير موجود" : "Content not found"}</NotFound>;

  if (kind === "events") return <EventDetail event={item} lang={lang} back={back} />;
  if (kind === "news") return <NewsDetail news={item} lang={lang} back={back} />;
  if (kind === "members") return <MemberDetail member={item} data={data} lang={lang} back={back} />;

  return (
    <article className={panelPage}>
      {back}
      <h1
        {...fallbackAttrs(item, "title", lang)}
        className="mt-3 text-2xl font-black text-primary sm:text-3xl"
      >
        {local(item, "title", lang)}
      </h1>
      {local(item, "role", lang) && (
        <p className="mt-2 font-bold text-primary">{local(item, "role", lang)}</p>
      )}
      <RichText
        value={local(item, "description", lang)}
        {...fallbackAttrs(item, "description", lang)}
        className="mt-4 leading-loose"
      />
      <div className="mt-6 grid gap-3">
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
              className="club-shape image-outline max-h-[70svh] w-full object-contain"
            />
          ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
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
  );
}
