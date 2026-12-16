import { contentImageUrls } from "@/lib/club/google-drive";
import { eventPeople, local, personField } from "@/lib/club/model";
import { dateParts } from "@/lib/club/event-timing";
import { itemPage } from "@/lib/club/paths";
import { storyEvents } from "@/lib/club/story-slider";
import { useClub } from "./club-context";
import { ClubLink } from "./ClubContent";
import { ContentImage } from "./ContentImage";
import { HomeStories } from "./HomeNews";
import { PageHero } from "./PageHero";

function useEvents() {
  const { lang, data } = useClub();
  const ar = lang === "ar";
  const both = (a?: string, e?: string) => (ar ? a : e) || a || "";
  const slider = storyEvents(data.events);
  const archive = slider.archive.map((item) => ({
    item,
    title: local(item, "title", lang),
    type: both(item.eventType, item.eventType_en),
    by: eventPeople(item, "presenter")
      .map((person) => personField(person, "name", lang))
      .join(ar ? "، " : ", "),
    date: dateParts(item.date, lang),
    src: contentImageUrls(item)[0],
    path: itemPage("events", item, data),
  }));
  return { ar, lang, story: slider.story, archive };
}

function Head({ ar }: { ar: boolean }) {
  return (
    <PageHero
      title={["الفعاليات", "Events"]}
      titleId="ev-heading"
      intro={ar ? "ورش ولقاءات وفعاليات النادي." : "Workshops, meetups and club events."}
      current={
        <header className="ev-head">
          <h1 id="ev-heading">{ar ? "الفعاليات" : "Events"}</h1>
        </header>
      }
    />
  );
}

export function EventsPage() {
  const { ar, lang, story, archive } = useEvents();
  const years: { year: string; months: { month: string; events: typeof archive }[] }[] = [];
  for (const e of archive) {
    const year = e.date?.year ?? "—";
    const month = e.date?.month ?? "—";
    let y = years.find((group) => group.year === year);

    if (!y) years.push((y = { year, months: [] }));
    const last = y.months[y.months.length - 1];

    if (last?.month === month) last.events.push(e);
    else y.months.push({ month, events: [e] });
  }

  return (
    <section className="ev-chronicle" aria-labelledby="ev-heading">
      <Head ar={ar} />
      <HomeStories
        kind="events"
        items={story}
        title={ar ? "أبرز الفعاليات" : "Top events"}
        single
        flip
      />
      {years.map(({ year, months }) => (
        <div key={year} className="nw-year" role="group" aria-label={year}>
          <p className="nw-year-num" aria-hidden="true">
            {year}
          </p>
          {months.map(({ month, events }) => (
            <section key={month} className="ev-year nw-month" aria-label={`${month} ${year}`}>
              <h2 className="ev-year-num">{month}</h2>
              <ol className="ev-record">
                {events.map((e) => (
                  <li key={e.item.id}>
                    <ClubLink path={e.path} className="ev-entry">
                      <span className="ev-entry-photo image-outline">
                        <ContentImage src={e.src} alt={e.title} lang={lang} />
                      </span>
                      <span className="ev-entry-body">
                        {e.date && (
                          <time dateTime={e.item.date} className="ev-entry-date">
                            {e.date.day} {e.date.month}
                          </time>
                        )}
                        <span className="ev-entry-title">{e.title}</span>
                        {(e.type || e.by) && (
                          <span className="ev-entry-meta">
                            {[e.type, e.by].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </span>
                    </ClubLink>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      ))}
    </section>
  );
}
