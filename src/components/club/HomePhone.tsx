import { Link } from "@tanstack/react-router";
import { dateParts } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/content-images";
import {
  fallbackAttrs,
  applicationsOpen,
  isUnavailableSection,
  local,
  safeUrl,
  type Content,
} from "@/lib/club/model";
import { hrefOf, itemPage } from "@/lib/club/paths";
import { storyEvents, storyMark } from "@/lib/club/story-slider";
import { teamGroups } from "@/lib/club/team";
import { brandButtonClass } from "./brand-button-styles";
import { ClubLink } from "./ClubContent";
import { ContentImage } from "./ContentImage";
import { FollowLink } from "./FollowLink";
import { StoryBadge, topNews } from "./HomeNews";
import { about } from "./HomeTimeline";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";
import { MemberCard } from "./TeamPage";
import { useClub } from "./club-context";
import { inks, motto } from "@/lib/club/motto";
import "./home-phone.css";

function Swipe({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <ul
      className={`-mx-4 snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:none] ${className}`}
    >
      {children}
    </ul>
  );
}

function Card({ item, kind }: { item: Content; kind: "events" | "news" }) {
  const { lang, data } = useClub();
  const date = dateParts(item.date, lang);

  return (
    <ClubLink
      path={itemPage(kind, item, data)}
      className="story-card image-outline group relative block overflow-hidden bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <ContentImage
        src={contentImageUrls(item)[0]}
        alt=""
        lang={lang}
        className="block aspect-video w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-hover:scale-[1.03]"
      />
      {kind === "events" && storyMark(item) === "upcoming" && <StoryBadge mark="upcoming" />}
      <span className="block p-4 text-foreground">
        <span
          {...fallbackAttrs(item, "title", lang)}
          className="line-clamp-3 min-h-[4.125em] text-sm font-extrabold leading-snug"
        >
          {local(item, "title", lang)}
        </span>
        {date && (
          <time dateTime={item.date} className="mt-1 block text-xs text-muted-foreground">
            {date.day} {date.month} {date.year}
          </time>
        )}
      </span>
    </ClubLink>
  );
}

function Row({ kind, items }: { kind: "events" | "news"; items: Content[] }) {
  return (
    <Swipe className="-my-1 flex">
      {items.map((item) => (
        <li key={item.id} className="w-[74%] shrink-0 snap-start sm:w-[45%]">
          <Card item={item} kind={kind} />
        </li>
      ))}
    </Swipe>
  );
}

export function HomeBoard() {
  const { lang, data, settings, committees } = useClub();
  const ar = lang === "ar";
  const groups = isUnavailableSection("members", data, settings)
    ? []
    : teamGroups(data.members, committees);
  const board = groups.find((group) => group.id === "board");
  const total = groups.reduce((sum, group) => sum + group.members.length, 0);

  if (!board) return null;

  return (
    <section>
      <SectionHeading
        title={board.name[ar ? 0 : 1]}
        path="members"
        label={ar ? `كل الأعضاء (${total})` : `All members (${total})`}
      />
      <Swipe className="home-board grid auto-cols-[max(40%,9rem)] grid-flow-col grid-rows-2 sm:auto-cols-[30%] lg:mx-0 lg:grid-flow-row lg:grid-cols-5 lg:grid-rows-none lg:gap-4 lg:overflow-visible lg:px-0">
        {board.members.map((member) => (
          <li key={member.id} className="grid snap-start">
            <MemberCard member={member} group={board} lang={lang} />
          </li>
        ))}
      </Swipe>
    </section>
  );
}

export function HomePhone() {
  const { lang, data } = useClub();
  const ar = lang === "ar";
  const { story, archive } = storyEvents(data.events);
  const events = [...story.filter((event) => !archive.includes(event)), ...archive];
  const news = topNews(data.news);

  return (
    <div className="home-phone mx-auto flex w-full max-w-2xl flex-col gap-16 lg:hidden">
      <p className="text-balance text-center text-base font-bold leading-relaxed text-muted-foreground">
        {about[lang]}
      </p>

      {data.events.length > 0 && (
        <section>
          <SectionHeading
            title={ar ? "فعاليات النادي" : "Club events"}
            path="events"
            label={
              ar ? `كل الفعاليات (${data.events.length})` : `All events (${data.events.length})`
            }
          />
          <Row kind="events" items={events} />
        </section>
      )}

      <HomeBoard />

      {news.length > 0 && (
        <section>
          <SectionHeading
            title={ar ? "من أخبار النادي" : "Club news"}
            path="news"
            label={ar ? "كل الأخبار" : "All news"}
          />
          <Row kind="news" items={news} />
        </section>
      )}
    </div>
  );
}

export function HomePhoneClosing() {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  return (
    <section className="mx-auto flex min-h-[calc(100svh-var(--header-h))] w-full max-w-2xl flex-col justify-center gap-10 lg:hidden">
      <Reveal as="h2" className="text-[min(13vw,6rem)] font-black leading-[1.35]">
        {motto[lang].map((word, index) => (
          <span key={word} className={`block ${inks[index]}`}>
            {word}
          </span>
        ))}
      </Reveal>
      {applicationsOpen(settings) ? (
        <Link to={hrefOf(lang, "join")} className={brandButtonClass("primary", "lg")}>
          {ar ? "انضم إلى النادي" : "Join the club"}
        </Link>
      ) : (
        <FollowLink instagram={safeUrl(settings.instagram)} lang={lang} />
      )}
    </section>
  );
}
