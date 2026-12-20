import { useState, type ReactNode } from "react";
import { CalendarDays, Clock3, Github, Hourglass, Linkedin, Tag, UserRound } from "lucide-react";
import {
  eventPeople,
  personField,
  safeUrl,
  type Content,
  type EventPerson,
  type Lang,
} from "@/lib/club/model";
import { itemPage } from "@/lib/club/paths";
import { contentImageUrls } from "@/lib/club/google-drive";
import {
  eventDisplayStatus,
  eventHasEnded,
  eventRegistrationIsAvailable,
  formatEventDuration,
  formatEventTime,
} from "@/lib/club/event-timing";
import { BrandButton } from "./BrandButton";
import { ContentImage } from "./ContentImage";
import { EventRegistrationForm } from "./EventRegistrationForm";
import { RichText } from "./RichText";
import { ClubLink, panelPage } from "./ClubContent";
import { useClub } from "./club-context";

function localizedEventField(
  event: Content,
  arabicKey: keyof Content,
  englishKey: keyof Content,
  lang: Lang,
) {
  const preferred = lang === "en" ? event[englishKey] : event[arabicKey];
  const fallback = event[arabicKey];
  return typeof preferred === "string"
    ? preferred.trim()
    : typeof fallback === "string"
      ? fallback.trim()
      : "";
}

export function formattedEventDate(date: string | undefined, lang: Lang) {
  if (!date) return "";
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;

  return new Intl.DateTimeFormat(lang === "ar" ? "ar-PS" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function EventFact({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof CalendarDays;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
        <Icon className="size-3.5 text-primary" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1 text-sm font-extrabold text-foreground">{value}</dd>
    </div>
  );
}

function useMember(person: EventPerson) {
  const { data } = useClub();
  const member = person.memberId
    ? data.members.find((item) => item.id === person.memberId)
    : undefined;
  const profile =
    member && member.profileEnabled !== false ? itemPage("members", member, data) : undefined;

  return { photo: member && contentImageUrls(member)[0], profile };
}

function PersonAvatar({ photo }: { photo?: string | undefined }) {
  const size = "size-12";

  return photo ? (
    <img
      src={photo}
      alt=""
      width={96}
      height={96}
      loading="lazy"
      className={`${size} club-shape image-outline shrink-0 object-cover object-top`}
    />
  ) : (
    <span
      className={`${size} club-shape flex shrink-0 items-center justify-center bg-card text-primary`}
    >
      <UserRound className="size-6" aria-hidden="true" />
    </span>
  );
}

function PersonLinks({ person }: { person: EventPerson }) {
  const links = (
    [
      ["linkedinUrl", "LinkedIn", Linkedin],
      ["githubUrl", "GitHub", Github],
    ] as const
  ).filter(([key]) => safeUrl(person[key]));
  if (!links.length) return null;

  return (
    <div className="mt-3 flex gap-3">
      {links.map(([key, label, Icon]) => (
        <a
          key={key}
          href={safeUrl(person[key])}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${label}: ${person.name_en || person.name}`}
          className="inline-flex size-9 items-center justify-center rounded-xl bg-card text-primary shadow-sm hover:bg-primary hover:text-primary-foreground"
        >
          <Icon className="size-5" aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}

function Presenter({ person, lang }: { person: EventPerson; lang: Lang }) {
  const { photo, profile } = useMember(person);
  const ar = lang === "ar";
  const name = personField(person, "name", lang) || (ar ? "سيُعلن عنه قريبًا" : "To be announced");

  return (
    <li className="club-shape flex items-start gap-3 bg-background/60 p-4">
      <PersonAvatar photo={photo} />
      <div className="min-w-0">
        <p className="break-words text-lg font-black">{name}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {personField(person, "bio", lang) ||
            (ar
              ? "ستُضاف نبذة عن مقدم الفعالية عند توفرها."
              : "A short presenter bio will be added when available.")}
        </p>
        {profile && (
          <ClubLink
            path={profile}
            className="mt-1 inline-flex min-h-11 items-center text-sm font-bold text-primary underline underline-offset-4"
          >
            {ar ? "الملف الشخصي" : "Profile"}
          </ClubLink>
        )}
        <PersonLinks person={person} />
      </div>
    </li>
  );
}

function Organizer({ person, lang }: { person: EventPerson; lang: Lang }) {
  const { photo, profile } = useMember(person);
  const chip = (
    <>
      {photo ? (
        <img
          src={photo}
          alt=""
          width={48}
          height={48}
          loading="lazy"
          className="image-outline size-6 rounded-full object-cover object-top"
        />
      ) : (
        <UserRound className="size-4" aria-hidden="true" />
      )}
      {personField(person, "name", lang)}
    </>
  );
  const className =
    "club-shape inline-flex min-h-9 items-center gap-2 bg-background/60 px-3 py-1 text-sm font-bold text-foreground";

  return (
    <li>
      {profile ? (
        <ClubLink path={profile} className={`${className} hover:text-primary`}>
          {chip}
        </ClubLink>
      ) : (
        <span className={className}>{chip}</span>
      )}
    </li>
  );
}

function EventPeople({ event, lang }: { event: Content; lang: Lang }) {
  const ar = lang === "ar";
  const found = eventPeople(event, "presenter");
  const presenters: EventPerson[] = found.length ? found : [{ role: "presenter" }];
  const organizers = eventPeople(event, "organizer");
  const headingId = `event-presenter-${event.id}`;

  return (
    <section aria-labelledby={headingId} className="mt-8">
      <h2 id={headingId} className="club-rule text-xl font-black">
        {presenters.length > 1
          ? ar
            ? "مقدمو الفعالية"
            : "Event presenters"
          : ar
            ? "مقدم الفعالية"
            : "Event presenter"}
      </h2>
      <ul className="mt-4 space-y-2">
        {presenters.map((person, index) => (
          <Presenter key={index} person={person} lang={lang} />
        ))}
      </ul>
      {organizers.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-bold text-muted-foreground">
            {ar ? "تنظيم" : "Organized by"}
          </h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {organizers.map((person, index) => (
              <Organizer key={index} person={person} lang={lang} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function EventDetail({
  event,
  lang,
  previewImage,
  back,
}: {
  event: Content;
  lang: Lang;
  previewImage?: string;
  back?: React.ReactNode;
}) {
  const ar = lang === "ar";
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const validImages = [...(previewImage ? [previewImage] : []), ...contentImageUrls(event)];
  const cover = validImages[0];
  const registrationAvailable = eventRegistrationIsAvailable(event);
  const ended = eventHasEnded(event);
  const displayStatus = eventDisplayStatus(event);
  const eventType = localizedEventField(event, "eventType", "eventType_en", lang);
  const unavailable = ar ? "يُحدّد لاحقًا" : "To be announced";

  const facts = [
    {
      icon: CalendarDays,
      label: ar ? "التاريخ" : "Date",
      value: event.date ? (
        <time dateTime={event.date}>{formattedEventDate(event.date, lang)}</time>
      ) : (
        unavailable
      ),
    },
    {
      icon: Clock3,
      label: ar ? "الموعد" : "Time",
      value: formatEventTime(event.eventTime, lang) || unavailable,
    },
    {
      icon: Hourglass,
      label: ar ? "المدة" : "Duration",
      value: formatEventDuration(event.durationMinutes, lang) || unavailable,
    },
    {
      icon: Tag,
      label: ar ? "نوع الفعالية" : "Event type",
      value: eventType || unavailable,
    },
  ];

  return (
    <>
      <article className={panelPage}>
        <header className="px-1 sm:px-0">
          {back}
          {(ended || displayStatus) && (
            <p className="club-shape mt-2 w-fit bg-background/60 px-3 py-1.5 text-sm font-bold text-primary">
              {ended || displayStatus === "past"
                ? ar
                  ? "انتهت هذه الفعالية"
                  : "This event has ended"
                : ar
                  ? "قادمة"
                  : "Upcoming"}
            </p>
          )}
          <h1 className="mt-3 text-balance text-xl font-black leading-relaxed text-primary sm:text-2xl sm:leading-relaxed">
            {lang === "en" ? event.title_en || event.title : event.title}
          </h1>
        </header>

        <figure className="club-shape image-outline mt-5 overflow-hidden bg-muted">
          {cover ? (
            <img
              src={cover}
              alt={event.title_en && lang === "en" ? event.title_en : event.title}
              width={1200}
              height={675}
              className="max-h-[70svh] w-full object-contain"
            />
          ) : (
            <>
              <ContentImage
                alt={event.title_en && lang === "en" ? event.title_en : event.title}
                lang={lang}
                className="aspect-video w-full object-cover"
              />
            </>
          )}
        </figure>

        <section aria-labelledby={`event-information-${event.id}`} className="mt-3">
          <h2 id={`event-information-${event.id}`} className="sr-only">
            {ar ? "معلومات الفعالية" : "Event information"}
          </h2>
          <dl className="club-shape grid grid-cols-2 gap-4 bg-background/60 p-4 sm:grid-cols-4">
            {facts.map((fact) => (
              <EventFact key={fact.label} {...fact} />
            ))}
          </dl>
        </section>

        {registrationAvailable && (
          <BrandButton
            type="button"
            className="mt-4 w-full sm:w-auto"
            aria-expanded={registrationOpen}
            aria-controls={`event-registration-${event.id}`}
            onClick={() => setRegistrationOpen((open) => !open)}
          >
            {registrationOpen
              ? ar
                ? "إخفاء نموذج التسجيل"
                : "Hide registration form"
              : ar
                ? "سجّل في الفعالية"
                : "Register for the event"}
          </BrandButton>
        )}

        <section aria-labelledby={`event-about-${event.id}`} className="mt-8">
          <h2 id={`event-about-${event.id}`} className="club-rule text-xl font-black">
            {ar ? "عن الفعالية" : "About the event"}
          </h2>
          <RichText
            value={lang === "en" ? event.description_en || event.description : event.description}
            className="mt-3 px-1 leading-loose sm:px-0 sm:text-[1.0625rem] sm:leading-loose"
          />
        </section>

        <EventPeople event={event} lang={lang} />

        {validImages.length > 1 && (
          <section
            className="mt-8 grid gap-3 sm:grid-cols-2"
            aria-label={ar ? "صور الفعالية" : "Event photos"}
          >
            {validImages.slice(1).map((url, index) => (
              <img
                key={url}
                src={url}
                alt={`${event.title_en && lang === "en" ? event.title_en : event.title} — ${index + 2}`}
                width={800}
                height={450}
                loading="lazy"
                className="club-shape image-outline aspect-video w-full object-cover"
              />
            ))}
          </section>
        )}
      </article>

      {registrationAvailable && registrationOpen && <EventRegistrationForm event={event} />}
    </>
  );
}
