import type { CSSProperties } from "react";
import { eventHasEnded, dateParts, nextEvent } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/content-images";
import { fallbackAttrs, local, type Content } from "@/lib/club/model";
import { itemPage } from "@/lib/club/paths";
import { ClubLink } from "./ClubContent";
import { ContentImage } from "./ContentImage";
import { Reveal } from "./Reveal";
import { useClub } from "./club-context";

export const about = {
  ar: "نادٍ طلابي في الكلية الجامعية للعلوم التطبيقية، يديره طلبته.",
  en: "A student-run club at the University College of Applied Sciences.",
};

function highlights(events: Content[]) {
  const past = events
    .filter((event) => event.date && contentImageUrls(event)[0] && eventHasEnded(event, new Date()))
    .sort((a, b) => a.date!.localeCompare(b.date!));
  const months = new Map(past.map((event) => [event.date!.slice(0, 7), event]));

  return [...months.values()].slice(-5);
}

export function HomeTimeline() {
  const { lang, data } = useClub();
  const ar = lang === "ar";
  const steps = highlights(data.events);
  const since = dateParts(steps[0]?.date, lang);
  const next = nextEvent(data.events);

  return (
    <section>
      <p className="text-balance text-center text-base font-bold leading-relaxed text-muted-foreground">
        {about[lang].split(" ").map((word, index) => (
          <span key={index}>
            <span className="tl-word" style={{ "--i": index } as CSSProperties}>
              {word}
            </span>{" "}
          </span>
        ))}
      </p>
      {since && (
        <Reveal as="h2" className="club-rule mt-16 text-2xl font-black">
          {ar ? `منذ ${since.month}` : `Since ${since.month}`}
        </Reveal>
      )}
      <ol className="tl-line">
        {steps.map((event) => {
          const date = dateParts(event.date, lang);
          const type = local(event, "eventType", lang);

          return (
            <li key={event.id}>
              <p className="mb-3 flex items-baseline gap-2 leading-none">
                <span className="text-3xl font-black tabular-nums text-primary">{date?.day}</span>
                <span className="text-base font-extrabold text-primary">{date?.month}</span>
                <span
                  {...fallbackAttrs(event, "eventType", lang)}
                  className="text-sm font-bold text-muted-foreground"
                >
                  {type}
                </span>
              </p>
              <ClubLink
                path={itemPage("events", event, data)}
                className="tl-photo image-outline block overflow-hidden rounded-lg"
              >
                <ContentImage
                  src={contentImageUrls(event)[0]}
                  alt={local(event, "title", lang)}
                  lang={lang}
                  loading="lazy"
                  className="block aspect-video w-full object-cover"
                />
              </ClubLink>
            </li>
          );
        })}

        {steps.length > 0 && (
          <li>
            <p className="text-sm font-bold text-muted-foreground">
              {ar ? "الفعالية القادمة" : "Next event"}
            </p>
            <p className="mt-1 text-xl font-black leading-relaxed">
              {next ? (
                <ClubLink path={itemPage("events", next, data)}>
                  <span {...fallbackAttrs(next, "title", lang)}>{local(next, "title", lang)}</span>
                </ClubLink>
              ) : ar ? (
                "ستُعلن قريبًا"
              ) : (
                "Announced soon"
              )}
            </p>
          </li>
        )}
      </ol>
    </section>
  );
}
