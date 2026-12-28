import type { ReactNode } from "react";
import { Github, Linkedin } from "lucide-react";
import {
  eventPeople,
  fallbackAttrs,
  local,
  safeUrl,
  type Content,
  type ContentCollection,
  type Lang,
} from "@/lib/club/model";
import { contentImageUrls } from "@/lib/club/content-images";
import { itemPage } from "@/lib/club/paths";
import { plainRichText } from "@/lib/club/rich-text";
import { byDate, eventHasEnded, formatDate } from "@/lib/club/event-timing";
import { ClubLink, panelPage } from "./ClubContent";
import { RichText } from "./RichText";
import { Portrait } from "./TeamPage";

const roleLabels = {
  presenter: { ar: "تقديم", ended: "Presented", upcoming: "Presenting" },
  organizer: { ar: "تنظيم", ended: "Organized", upcoming: "Organizing" },
} as const;

export function MemberDetail({
  member,
  data,
  lang,
  back,
}: {
  member: Content;
  data: Record<ContentCollection, Content[]>;
  lang: Lang;
  back: ReactNode;
}) {
  const ar = lang === "ar";
  const name = local(member, "title", lang);
  const photo = contentImageUrls(member)[0];
  const newest = [...data.events].sort((a, b) => byDate(b, a));
  const description = local(member, "description", lang);
  const bio = newest
    .flatMap((event) => eventPeople(event, "presenter"))
    .filter((person) => person.memberId === member.id)
    .map((person) => (ar ? person.bio : person.bio_en) ?? "")
    .find((text) => plainRichText(text).trim());
  const events = newest.flatMap((event) => {
    const roles = (["presenter", "organizer"] as const).filter((role) =>
      eventPeople(event, role).some((person) => person.memberId === member.id),
    );

    return roles.length ? [{ event, roles }] : [];
  });

  return (
    <article className={panelPage}>
      {back}
      <div className="mt-3 flex flex-col items-start gap-5 sm:flex-row sm:gap-6">
        <div className="team-card w-40 shrink-0 self-center sm:w-48 sm:self-start">
          <Portrait photo={photo} alt={name} />
        </div>
        <div className="min-w-0">
          <h1
            {...fallbackAttrs(member, "title", lang)}
            className="text-balance break-words text-2xl font-black leading-relaxed sm:text-3xl sm:leading-relaxed"
          >
            {name}
          </h1>
          <p className="mt-1 font-bold text-primary">
            {local(member, "role", lang) || (ar ? "عضو النادي التكنولوجي" : "UCAS IT Club member")}
          </p>
          <RichText
            value={description}
            {...fallbackAttrs(member, "description", lang)}
            className="mt-3 leading-loose"
          />
          {bio && plainRichText(bio).trim() !== plainRichText(description).trim() && (
            <RichText value={bio} className="mt-3 leading-loose" />
          )}
          <div className="mt-3 flex flex-wrap items-center gap-5">
            {(
              [
                ["githubUrl", "GitHub", Github],
                ["linkedinUrl", "LinkedIn", Linkedin],
              ] as const
            ).map(([key, label, Icon]) =>
              safeUrl(member[key]) ? (
                <a
                  key={key}
                  href={safeUrl(member[key])}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 font-bold text-primary"
                >
                  <Icon size={20} aria-hidden="true" /> {label}
                </a>
              ) : null,
            )}
          </div>
        </div>
      </div>

      {events.length > 0 && (
        <section className="mt-8" aria-labelledby="member-events">
          <h2 id="member-events" className="club-rule text-xl font-black">
            {ar ? "في فعاليات النادي" : "At club events"}
          </h2>
          <ul className="mt-4 space-y-2">
            {events.map(({ event, roles }) => (
              <li key={event.id}>
                <ClubLink
                  path={itemPage("events", event, data)}
                  className="club-shape block bg-background/60 p-4 hover:bg-background"
                >
                  <span
                    {...fallbackAttrs(event, "title", lang)}
                    className="block font-extrabold text-pretty"
                  >
                    {local(event, "title", lang)}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {roles
                      .map((role) => {
                        const label = roleLabels[role];
                        if (ar) return label.ar;
                        return eventHasEnded(event) ? label.ended : label.upcoming;
                      })
                      .join(ar ? "، " : ", ")}
                    {event.date && ` · ${formatDate(event.date, lang)}`}
                  </span>
                </ClubLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(member.images?.length ?? 0) > 1 && (
        <div className="mt-8 grid gap-3">
          {member
            .images!.slice(1)
            .map((image) =>
              safeUrl(image) ? (
                <img
                  key={image}
                  src={safeUrl(image)}
                  alt={name}
                  loading="lazy"
                  className="club-shape image-outline max-h-[70svh] w-full object-contain"
                />
              ) : null,
            )}
        </div>
      )}
    </article>
  );
}
