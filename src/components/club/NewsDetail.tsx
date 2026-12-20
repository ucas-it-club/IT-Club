import type { ReactNode } from "react";
import { CalendarDays, UserRound } from "lucide-react";
import { local, type Content, type Lang } from "@/lib/club/model";
import { contentImageUrls } from "@/lib/club/google-drive";
import { siteName } from "@/lib/club/seo";
import { ClubLink } from "./ClubContent";
import { ContentImage } from "./ContentImage";
import { RichText } from "./RichText";

function formattedNewsDate(date: string, lang: Lang) {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;

  return new Intl.DateTimeFormat(lang === "ar" ? "ar-PS" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

export function NewsDetail({
  news,
  lang,
  previewImage,
  back,
}: {
  news: Content;
  lang: Lang;
  previewImage?: string;
  back?: ReactNode;
}) {
  const ar = lang === "ar";
  const title = local(news, "title", lang);
  const validImages = [...(previewImage ? [previewImage] : []), ...contentImageUrls(news)];
  const cover = validImages[0];

  return (
    <article className="club-panel mx-auto max-w-3xl p-4 sm:p-8">
      <header className="px-1 sm:px-2">
        {back}
        <h1 className="mt-3 text-balance text-2xl font-black leading-relaxed text-primary sm:text-3xl sm:leading-relaxed">
          {title}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-bold text-muted-foreground">
          {news.date && (
            <time dateTime={news.date} className="flex items-center gap-2">
              <CalendarDays className="size-4 text-primary" aria-hidden="true" />
              {formattedNewsDate(news.date, lang)}
            </time>
          )}
          <p className="flex items-center gap-2">
            <UserRound className="size-4 text-primary" aria-hidden="true" />
            <span>{ar ? "بواسطة" : "By"}</span>
            <ClubLink path="about" className="text-primary underline underline-offset-4">
              {siteName[lang]}
            </ClubLink>
          </p>
        </div>
      </header>

      {/* News covers often carry text, so they keep their own shape. */}
      <figure className="club-shape image-outline mt-6 overflow-hidden bg-muted">
        {cover ? (
          <img src={cover} alt={title} width={1200} height={675} className="h-auto w-full" />
        ) : (
          <>
            <ContentImage alt={title} lang={lang} className="aspect-video w-full object-cover" />
            <figcaption className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              {ar
                ? "صورة تعريفية للنادي — تُضاف صورة الخبر عند توفرها."
                : "Club illustration — the news image will be added when available."}
            </figcaption>
          </>
        )}
      </figure>

      <RichText
        value={local(news, "description", lang)}
        className="mt-6 px-1 text-base leading-loose text-foreground sm:px-2 sm:text-[1.0625rem] sm:leading-loose"
      />

      {validImages.length > 1 && (
        <section
          className="mt-8 grid gap-3 sm:grid-cols-2"
          aria-label={ar ? "صور الخبر" : "News photos"}
        >
          {validImages.slice(1).map((url, index) => (
            <img
              key={url}
              src={url}
              alt={`${title} — ${index + 2}`}
              width={800}
              height={450}
              loading="lazy"
              className="club-shape image-outline aspect-video w-full object-cover"
            />
          ))}
        </section>
      )}
    </article>
  );
}
