import { Link } from "@tanstack/react-router";
import {
  ArrowUp,
  CalendarDays,
  Facebook,
  Github,
  Instagram,
  Linkedin,
  Mail,
  MessageSquareWarning,
} from "lucide-react";
import { brandButtonClass } from "./brand-button-styles";
import { Reveal } from "./Reveal";
import { useClub } from "./club-context";
import { GazaTime } from "./GazaTime";
import { dateParts, nextEvent } from "@/lib/club/event-timing";
import { collegeUrl, isUnavailableSection, local, safeUrl } from "@/lib/club/model";
import { hrefOf, itemPage } from "@/lib/club/paths";
import { rememberFeedbackSource } from "@/lib/club/feedback";
import "./site-footer.css";

const sections: [string, string, string][] = [
  ["about", "من نحن", "About"],
  ["members", "الفريق", "Team"],
  ["events", "الفعاليات", "Events"],
  ["news", "الأخبار", "News"],
  ["partners", "الشراكات", "Partners"],
  ["contact", "تواصل معنا", "Contact"],
];

const socials = [
  ["facebook", Facebook, "فيسبوك", "Facebook"],
  ["instagram", Instagram, "إنستغرام", "Instagram"],
  ["linkedin", Linkedin, "لينكدإن", "LinkedIn"],
  ["github", Github, "غيت هب", "GitHub"],
] as const;

const credits = [
  ["https://www.linkedin.com/in/haladalloul/", "هلا دلول", "Hala Dalloul"],
  ["https://github.com/Abdalrahman-py", "عبدالرحمن الشيخ خليل", "Abdalrahman Elshaikh Khalil"],
] as const;

const item =
  "club-sheen-text inline-flex min-h-10 lg:min-h-8 items-center gap-2 text-muted-foreground";
const caption = "text-sm font-bold text-muted-foreground";
const figure = "mt-2 w-fit text-3xl font-black tabular-nums text-primary";

function Segment({
  title,
  className = "",
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`px-4 py-6 ${className}`}>
      <h2 className="club-rule is-shown text-base font-black">{title}</h2>
      <div className="mt-3">{children}</div>
    </div>
  );
}

export function SiteFooter() {
  const { lang, settings, data, error, visitorCount } = useClub();
  const ar = lang === "ar";
  const email = settings.email?.trim();
  const links = socials.filter(([key]) => safeUrl(settings[key]));
  const shown = sections.filter(([path]) => error || !isUnavailableSection(path, data, settings));
  const hasEvents = shown.some(([path]) => path === "events");
  const next = nextEvent(data.events);
  const nextDate = dateParts(next?.date, lang);
  const college = ar
    ? "الكلية الجامعية للعلوم التطبيقية"
    : "University College of Applied Sciences";

  return (
    <footer className="mt-20 border-t border-border bg-brand-gradient-soft text-foreground">
      <div className="mx-auto grid max-w-6xl lg:grid-cols-[1.5fr_1.5fr_1fr] lg:divide-x lg:divide-border lg:rtl:divide-x-reverse">
        <Segment title={ar ? "تواصل معنا" : "Get in touch"}>
          {email && (
            <a
              href={`mailto:${email}`}
              dir="ltr"
              className="inline-flex min-h-11 items-center gap-3 break-all text-lg font-extrabold text-primary"
            >
              <Mail size={20} aria-hidden="true" className="shrink-0" />
              {email}
            </a>
          )}
        </Segment>

        <Segment
          title={ar ? "الفعالية القادمة" : "Next event"}
          className="border-t border-border lg:border-t-0"
        >
          <div className="rounded-3xl border border-border bg-card p-4 shadow-card">
            <p className="flex items-start gap-3 text-lg font-extrabold">
              <CalendarDays size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
              {next ? (
                <Link to={hrefOf(lang, itemPage("events", next, data))} className="hover:underline">
                  {local(next, "title", lang)}
                </Link>
              ) : ar ? (
                "ستُعلن قريبًا"
              ) : (
                "Announced soon"
              )}
            </p>
            {nextDate && (
              <p className={`mt-1 ${caption}`}>
                {nextDate.day} {nextDate.month} {nextDate.year}
              </p>
            )}
            {hasEvents && (
              <Link
                to={hrefOf(lang, "events")}
                className={brandButtonClass("outline", "sm", "mt-3 min-h-11")}
              >
                {ar ? "كل الفعاليات" : "All events"}
              </Link>
            )}
          </div>
        </Segment>

        <dl className="grid grid-cols-2 border-t border-border lg:grid-cols-1 lg:border-t-0">
          <div className="px-4 py-6">
            <dt className={caption}>{ar ? "الوقت في غزة" : "Time in Gaza"}</dt>
            <dd className={figure} dir="ltr">
              <GazaTime seconds={false} />
            </dd>
          </div>
          <div className="border-s border-border px-4 py-6 lg:border-s-0 lg:border-t">
            <dt className={caption}>{ar ? "زوار الموقع" : "Site visitors"}</dt>
            <dd className={figure}>
              {visitorCount === null ? "—" : visitorCount.toLocaleString("en-US")}
            </dd>
          </div>
        </dl>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto grid max-w-6xl grid-cols-2 text-sm lg:grid-cols-4 [&>*:nth-child(even)]:border-s [&>*:nth-child(n+3)]:border-t lg:[&>*:nth-child(n+2)]:border-s lg:[&>*]:border-t-0 [&>*]:border-border">
          <Segment title={ar ? "الأقسام" : "Sections"}>
            <ul>
              {shown.map(([path, a, e]) => (
                <li key={path}>
                  <Link to={hrefOf(lang, path)} className={item}>
                    {ar ? a : e}
                  </Link>
                </li>
              ))}
            </ul>
          </Segment>

          <Segment title={ar ? "تابعنا" : "Follow"}>
            <ul>
              {links.map(([key, Icon, a, e]) => (
                <li key={key}>
                  <a
                    href={safeUrl(settings[key])}
                    target="_blank"
                    rel="noopener noreferrer me"
                    className={item}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {ar ? a : e}
                  </a>
                </li>
              ))}
            </ul>
          </Segment>

          <Segment title={ar ? "الكلية" : "College"}>
            <a href={collegeUrl[lang]} target="_blank" rel="noopener" className={item}>
              {college}
            </a>
          </Segment>

          <Segment title={ar ? "الموقع" : "This site"}>
            <ul>
              <li>
                <Link to={hrefOf(lang, "privacy")} className={item}>
                  {ar ? "الخصوصية والكوكيز" : "Privacy & cookies"}
                </Link>
              </li>
              <li>
                <Link
                  to={hrefOf(lang, "feedback")}
                  onClick={rememberFeedbackSource}
                  className={item}
                >
                  <MessageSquareWarning size={16} aria-hidden="true" />
                  {ar ? "ملاحظات على الموقع" : "Site feedback"}
                </Link>
              </li>
            </ul>
          </Segment>
        </div>
      </div>

      <Reveal className="mx-auto max-w-6xl border-t border-border px-4 py-4">
        <div className="footer-name">
          <p dir="ltr">UCAS IT CLUB</p>
        </div>
      </Reveal>

      <div className="border-t border-border">
        <div
          className={`mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 ${caption}`}
        >
          <p>© {new Date().getFullYear()} UCAS IT CLUB</p>
          <p>
            {ar ? "تصميم وتطوير " : "Designed and developed by "}
            {credits.map(([url, a, e], index) => (
              <span key={url}>
                {index > 0 && " · "}
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="club-sheen-text text-foreground"
                >
                  {ar ? a : e}
                </a>
              </span>
            ))}
          </p>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0 })}
            className="inline-flex min-h-11 items-center gap-2 text-foreground"
          >
            {ar ? "العودة للأعلى" : "Back to top"}
            <ArrowUp size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}
