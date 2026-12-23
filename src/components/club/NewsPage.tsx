import { dateParts } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/content-images";
import { fallbackAttrs, local, safeUrl } from "@/lib/club/model";
import { itemPage } from "@/lib/club/paths";
import { useClub } from "./club-context";
import { ClubLink } from "./ClubContent";
import { ContentImage } from "./ContentImage";
import { HomeStories, topNews } from "./HomeNews";
import { PageHero } from "./PageHero";

const inlineLink = "py-3 font-bold text-primary underline underline-offset-4";

export function NewsPage() {
  const { lang, data, settings } = useClub();
  const instagram = safeUrl(settings.instagram);
  const ar = lang === "ar";
  const news = [...data.news]
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .map((item) => ({
      item,
      title: local(item, "title", lang),
      meta: item.category ?? "",
      date: dateParts(item.date, lang),
      src: contentImageUrls(item)[0],
      path: itemPage("news", item, data),
    }));
  const years: { year: string; months: { month: string; stories: typeof news }[] }[] = [];
  for (const story of news) {
    const year = story.date?.year ?? "—";
    const month = story.date?.month ?? "—";
    let y = years.find((group) => group.year === year);

    if (!y) years.push((y = { year, months: [] }));
    const last = y.months[y.months.length - 1];

    if (last?.month === month) last.stories.push(story);
    else y.months.push({ month, stories: [story] });
  }

  return (
    <section className="ev-chronicle" aria-labelledby="nw-heading">
      <PageHero
        title={["الأخبار", "News"]}
        titleId="nw-heading"
        intro={ar ? "آخر ما يجري في النادي." : "The latest from the club."}
      />
      {news.length === 0 && (
        <p className="mx-auto mt-6 max-w-2xl px-4 text-center text-lg leading-loose text-muted-foreground">
          {ar ? "لا توجد أخبار بعد. يمكنك مشاهدة " : "No news yet. See our "}
          <ClubLink path="events" className={inlineLink}>
            {ar ? "الفعاليات السابقة" : "past events"}
          </ClubLink>
          {instagram && (
            <>
              {ar ? " أو متابعتنا على " : " or follow us on "}
              <a href={instagram} target="_blank" rel="noopener noreferrer" className={inlineLink}>
                {ar ? "إنستغرام" : "Instagram"}
              </a>
            </>
          )}
          .
        </p>
      )}
      <HomeStories
        kind="news"
        items={topNews(data.news)}
        title={ar ? "أبرز الأخبار" : "Top news"}
      />

      {years.map(({ year, months }) => (
        <div key={year} className="nw-year" role="group" aria-label={year}>
          <p className="nw-year-num" aria-hidden="true">
            {year}
          </p>
          {months.map(({ month, stories }) => (
            <section key={month} className="ev-year nw-month" aria-label={`${month} ${year}`}>
              <h2 className="ev-year-num">{month}</h2>
              <ol className="ev-record">
                {stories.map((story) => (
                  <li key={story.item.id}>
                    <ClubLink path={story.path} className="ev-entry">
                      <span className="ev-entry-photo image-outline">
                        <ContentImage src={story.src} alt={story.title} lang={lang} />
                      </span>
                      <span className="ev-entry-body">
                        {story.date && (
                          <time dateTime={story.item.date} className="ev-entry-date">
                            {story.date.day} {story.date.month}
                          </time>
                        )}
                        <span
                          {...fallbackAttrs(story.item, "title", lang)}
                          className="ev-entry-title"
                        >
                          {story.title}
                        </span>
                        {story.meta && <span className="ev-entry-meta">{story.meta}</span>}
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
