import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Gamepad2, Globe, Palette, Smartphone } from "lucide-react";
import { categories, local, type Content } from "@/lib/club/model";
import { countOf } from "@/lib/club/arabic-count";
import { dateParts } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/google-drive";
import { itemPage } from "@/lib/club/paths";
import { teamGroups } from "@/lib/club/team";
import { ClubLink } from "./ClubContent";
import { ContentImage } from "./ContentImage";
import { Reveal } from "./Reveal";
import { JoinBlock } from "./TeamPage";
import { useClub } from "./club-context";

const fieldIcons = [Smartphone, Globe, Gamepad2, Palette];

const forms = {
  event: { one: "فعالية واحدة", two: "فعاليتان", few: "فعاليات", many: "فعاليةً", other: "فعالية" },
  member: { one: "عضو واحد", two: "عضوان", few: "أعضاء", many: "عضوًا", other: "عضو" },
};

function useFacts() {
  const { lang, data, settings } = useClub();
  const ar = lang === "ar";
  const groups = teamGroups(data.members).filter((group) => group.id !== "others");
  const members = groups.reduce((sum, group) => sum + group.members.length, 0);
  const board = groups.find((group) => group.id === "board")?.members.length ?? 0;
  const events = data.events
    .filter((event) => event.date)
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const first = dateParts(events.at(-1)?.date, lang);
  const count = (n: number, form: keyof typeof forms, en: string) =>
    ar ? countOf(n, forms[form]) : `${n} ${en}${n === 1 ? "" : "s"}`;

  return {
    lang,
    ar,
    data,
    teamVisible: settings.teamVisible !== false,
    groups,
    members,
    board,
    events,
    since:
      first && (ar ? `منذ ${first.month} ${first.year}` : `since ${first.month} ${first.year}`),
    count,
  };
}

type Facts = ReturnType<typeof useFacts>;

function Num({ children }: { children: ReactNode }) {
  return <span className="about-num">{children}</span>;
}

function EventRows({ facts }: { facts: Facts }) {
  const { lang, ar, data, events } = facts;
  if (!events.length) return null;
  return (
    <>
      <ol className="about-rows">
        {events.slice(0, 3).map((event: Content) => {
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
                <span className="about-row-title">{local(event, "title", lang)}</span>
              </ClubLink>
            </li>
          );
        })}
      </ol>
      <ClubLink path="events" className="about-more">
        {ar ? "كل الفعاليات" : "All events"}
        {ar ? <ArrowLeft size={16} aria-hidden /> : <ArrowRight size={16} aria-hidden />}
      </ClubLink>
    </>
  );
}

function FieldGrid({ facts }: { facts: Facts }) {
  return (
    <ul className="about-fields">
      {categories.map(([key, arabic, english], index) => {
        const Icon = fieldIcons[index]!;
        return (
          <li key={key}>
            <Icon size={28} strokeWidth={1.75} aria-hidden />
            {facts.ar ? arabic : english}
          </li>
        );
      })}
    </ul>
  );
}

function GroupRows({ facts }: { facts: Facts }) {
  const { ar, groups, teamVisible, count } = facts;
  const Arrow = ar ? ArrowLeft : ArrowRight;
  return (
    <ul className="about-rows">
      {groups.map((group) => {
        const body = (
          <>
            <span className="about-row-title">{group.name[ar ? 0 : 1]}</span>
            <span className="about-row-text">{group.purpose[ar ? 0 : 1]}</span>
            <span className="about-row-count">
              {count(group.members.length, "member", "member")}
            </span>
            {teamVisible && <Arrow size={18} aria-hidden className="about-row-arrow" />}
          </>
        );
        return (
          <li key={group.id}>
            {teamVisible ? (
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
  );
}

function Verbs({ facts }: { facts: Facts }) {
  const { ar, events, since, board, members, count } = facts;
  const verbs = [
    {
      id: "learn",
      word: ar ? "نتعلم" : "We learn",
      line: ar ? "في أربعة مجالات." : "Across four fields.",
      body: <FieldGrid facts={facts} />,
    },
    {
      id: "innovate",
      word: ar ? "نبتكر" : "We innovate",
      line: events.length ? (
        ar ? (
          <>
            ورش ولقاءات يُنظّمها النادي، <Num>{count(events.length, "event", "event")}</Num>{" "}
            <span className="whitespace-nowrap">{since}</span>.
          </>
        ) : (
          <>
            Workshops and meetups run by the club:{" "}
            <Num>{count(events.length, "event", "event")}</Num>{" "}
            <span className="whitespace-nowrap">{since}</span>.
          </>
        )
      ) : null,
      body: <EventRows facts={facts} />,
    },
    {
      id: "advance",
      word: ar ? "نتقدم" : "We advance",
      line: facts.groups.length ? (
        ar ? (
          <>
            تقود النادي هيئة إدارية من <Num>{countOf(board, forms.member)}</Num>، ويعمل{" "}
            <Num>{countOf(members - board, forms.member)}</Num> في ثلاث لجان.
          </>
        ) : (
          <>
            A Board of <Num>{board}</Num> leads the club, and{" "}
            <Num>{count(members - board, "member", "member")}</Num> work in three committees.
          </>
        )
      ) : null,
      body: <GroupRows facts={facts} />,
    },
  ];

  return (
    <div className="about-verbs">
      {verbs.map((verb) => (
        <section key={verb.id} className="about-verb" aria-labelledby={`about-${verb.id}`}>
          <Reveal className="about-verb-head">
            <h2 id={`about-${verb.id}`} className="about-verb-word">
              {verb.word}
            </h2>
            {verb.line && <p className="about-verb-line">{verb.line}</p>}
          </Reveal>
          <Reveal className="about-verb-body">{verb.body}</Reveal>
        </section>
      ))}
    </div>
  );
}

export function AboutSections() {
  const facts = useFacts();
  return (
    <div className="about">
      <Verbs facts={facts} />
      <JoinBlock />
    </div>
  );
}
