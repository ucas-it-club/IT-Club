import { Link } from "@tanstack/react-router";
import { dateParts, nextEvent } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/google-drive";
import {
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
import { HomeTimeline } from "./HomeTimeline";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";
import { MemberCard } from "./TeamPage";
import { useClub } from "./club-context";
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

function Card({ item, kind, eager }: { item: Content; kind: "events" | "news"; eager: boolean }) {
  const { lang, data } = useClub();
  const date = dateParts(item.date, lang);

  return (
    <ClubLink
      path={itemPage(kind, item, data)}
      className="image-outline group relative block overflow-hidden rounded-lg bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <ContentImage
        src={contentImageUrls(item)[0]}
        alt=""
        lang={lang}
        loading={eager ? "eager" : "lazy"}
        className="block aspect-video w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-hover:scale-[1.03]"
      />
      {kind === "events" && storyMark(item) === "upcoming" && <StoryBadge mark="upcoming" />}
      <span className="block p-4 text-foreground">
        <span className="line-clamp-3 min-h-[4.125em] text-sm font-extrabold leading-snug">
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
      {items.map((item, index) => (
        <li key={item.id} className="w-[82%] shrink-0 snap-start">
          <Card item={item} kind={kind} eager={kind === "events" && index === 0} />
        </li>
      ))}
    </Swipe>
  );
}

const pictured = (items: Content[]) => items.filter((item) => contentImageUrls(item)[0]);

export function HomePhone() {
  const { lang, data, settings } = useClub();
  const ar = lang === "ar";
  const { story, archive } = storyEvents(data.events);
  const events = pictured([...story.filter((event) => !archive.includes(event)), ...archive]);
  const next = nextEvent(data.events);
  const groups = isUnavailableSection("members", data, settings) ? [] : teamGroups(data.members);
  const board = groups.find((group) => group.id === "board");
  const total = groups.reduce((sum, group) => sum + group.members.length, 0);
  const news = pictured(topNews(data.news));

  return (
    <div className="home-phone flex flex-col gap-16 sm:hidden">
      <HomeTimeline />

      {data.events.length > 0 && (
        <section>
          <SectionHeading
            title={ar ? "فعاليات النادي" : "Club events"}
            path="events"
            label={
              ar ? `كل الفعاليات (${data.events.length})` : `All events (${data.events.length})`
            }
          />
          {next && !contentImageUrls(next)[0] && (
            <ClubLink
              path={itemPage("events", next, data)}
              className="mb-4 flex min-h-11 flex-wrap items-center gap-x-1 text-sm font-bold text-muted-foreground"
            >
              {ar ? "الفعالية القادمة: " : "Next event: "}
              <span className="text-foreground">{local(next, "title", lang)}</span>
            </ClubLink>
          )}
          <Row kind="events" items={events} />
        </section>
      )}

      {board && (
        <section>
          <SectionHeading
            title={board.name[ar ? 0 : 1]}
            path="members"
            label={ar ? `كل الأعضاء (${total})` : `All members (${total})`}
          />
          <Swipe className="home-board grid auto-cols-[max(46%,10rem)] grid-flow-col grid-rows-2">
            {board.members.map((member) => (
              <li key={member.id} className="grid snap-start">
                <MemberCard member={member} group={board} lang={lang} />
              </li>
            ))}
          </Swipe>
        </section>
      )}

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

const motto = {
  ar: ["نتعلم", "نبتكر", "نتقدم"],
  en: ["Learn.", "Innovate.", "Advance."],
} as const;
const inks = [
  "text-[color:var(--bh-ink-1)]",
  "text-[color:var(--bh-ink-2)]",
  "text-[color:var(--bh-ink-3)]",
];

export function HomePhoneClosing() {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  return (
    <section className="flex min-h-[calc(100svh-var(--header-h))] flex-col justify-center gap-10 sm:hidden">
      <Reveal as="h2" className="text-[13vw] font-black leading-[1.35]">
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
