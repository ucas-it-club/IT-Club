import type { ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Gamepad2,
  Globe,
  Palette,
  Smartphone,
  type LucideIcon,
} from "lucide-react";
import { fallbackAttrs, categories, local } from "@/lib/club/model";
import { countOf, nouns } from "@/lib/club/count";
import { dateParts } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/content-images";
import { itemPage } from "@/lib/club/paths";
import { teamGroups } from "@/lib/club/team";
import { ClubLink } from "./ClubContent";
import { ContentImage } from "./ContentImage";
import { Reveal } from "./Reveal";
import { JoinBlock } from "./TeamPage";
import { useClub } from "./club-context";

const fieldIcons = {
  mobile: Smartphone,
  web: Globe,
  games: Gamepad2,
  multimedia: Palette,
} satisfies Record<(typeof categories)[number][0], LucideIcon>;

function Num({ children }: { children: ReactNode }) {
  return <span className="about-num">{children}</span>;
}

function Verb({
  id,
  word,
  line,
  children,
}: {
  id: string;
  word: string;
  line: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="about-verb" aria-labelledby={`about-${id}`}>
      <Reveal className="about-verb-head">
        <h2 id={`about-${id}`} className="about-verb-word">
          {word}
        </h2>
        {line && <p className="about-verb-line">{line}</p>}
      </Reveal>
      <Reveal className="about-verb-body">{children}</Reveal>
    </section>
  );
}

function Learn() {
  const { lang } = useClub();
  const ar = lang === "ar";
  return (
    <Verb
      id="learn"
      word={ar ? "نتعلم" : "We learn"}
      line={ar ? "في أربعة مجالات." : "Across four fields."}
    >
      <ul className="about-fields">
        {categories.map(([key, arabic, english]) => {
          const Icon = fieldIcons[key];
          return (
            <li key={key}>
              <Icon size={28} strokeWidth={1.75} aria-hidden />
              {ar ? arabic : english}
            </li>
          );
        })}
      </ul>
    </Verb>
  );
}

function Innovate() {
  const { lang, data } = useClub();
  const ar = lang === "ar";
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const events = data.events
    .filter((event) => event.date)
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const first = dateParts(events.at(-1)?.date, lang);
  if (!events.length) return null;

  return (
    <Verb
      id="innovate"
      word={ar ? "نبتكر" : "We innovate"}
      line={
        <>
          {ar ? "ورش ولقاءات يُنظّمها النادي، " : "Workshops and meetups run by the club: "}
          <Num>{countOf(events.length, lang, nouns.event)}</Num>{" "}
          {first && (
            <span className="whitespace-nowrap">
              {ar ? "منذ" : "since"} {first.month} {first.year}
            </span>
          )}
          .
        </>
      }
    >
      <ol className="about-rows">
        {events.slice(0, 3).map((event) => {
          const day = dateParts(event.date, lang);
          return (
            <li key={event.id}>
              <ClubLink
                path={itemPage("events", event, data)}
                className="about-row about-row-event"
              >
                <span className="about-row-photo image-outline">
                  <ContentImage src={contentImageUrls(event)[0]} alt="" lang={lang} />
                </span>
                <span className="about-row-meta">
                  {day && `${day.day} ${day.month} ${day.year}`}
                </span>
                <span {...fallbackAttrs(event, "title", lang)} className="about-row-title">
                  {local(event, "title", lang)}
                </span>
              </ClubLink>
            </li>
          );
        })}
      </ol>
      <ClubLink path="events" className="about-more">
        {ar ? "كل الفعاليات" : "All events"}
        <Arrow size={16} aria-hidden />
      </ClubLink>
    </Verb>
  );
}

function Advance() {
  const { lang, data, settings, committees } = useClub();
  const ar = lang === "ar";
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const linked = settings.teamVisible !== false;
  const groups = teamGroups(data.members, committees).filter((group) => group.id !== "others");
  if (!groups.length) return null;
  const members = groups.reduce((sum, group) => sum + group.members.length, 0);
  const board = groups.find((group) => group.id === "board")?.members.length ?? 0;
  const count = (n: number) => <Num>{countOf(n, lang, nouns.member)}</Num>;

  return (
    <Verb
      id="advance"
      word={ar ? "نتقدم" : "We advance"}
      line={
        ar ? (
          <>
            تقود النادي هيئة إدارية من {count(board)}، ويعمل {count(members - board)} في ثلاث لجان.
          </>
        ) : (
          <>
            A Board of {count(board)} leads the club, and {count(members - board)} work in three
            committees.
          </>
        )
      }
    >
      <ul className="about-rows">
        {groups.map((group) => {
          const body = (
            <>
              <span className="about-row-title">{group.name[ar ? 0 : 1]}</span>
              <span className="about-row-text">{group.purpose[ar ? 0 : 1]}</span>
              <span className="about-row-count">
                {countOf(group.members.length, lang, nouns.member)}
              </span>
              {linked && <Arrow size={18} aria-hidden className="about-row-arrow" />}
            </>
          );
          return (
            <li key={group.id}>
              {linked ? (
                <ClubLink path="members" hash={group.id} className="about-row about-row-group">
                  {body}
                </ClubLink>
              ) : (
                <div className="about-row about-row-group">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Verb>
  );
}

export function AboutSections() {
  return (
    <div className="about">
      <div className="about-verbs">
        <Learn />
        <Innovate />
        <Advance />
      </div>
      <JoinBlock />
    </div>
  );
}
