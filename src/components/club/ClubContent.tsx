import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, ExternalLink } from "lucide-react";
import logo from "@/assets/ucas-logo.webp";
import { hrefOf, itemPage } from "@/lib/club/paths";
import {
  fallbackAttrs,
  local,
  pick,
  safeUrl,
  type Content,
  type ContentCollection,
} from "@/lib/club/model";
import { eventDisplayStatus } from "@/lib/club/event-timing";
import { contentImageUrls } from "@/lib/club/content-images";
import { plainRichText } from "@/lib/club/rich-text";
import { useClub } from "./club-context";
import { ContentImage } from "./ContentImage";
import { Reveal } from "./Reveal";

export const linkClass =
  "club-action inline-flex items-center justify-center gap-2 rounded-full border-2 border-primary/30 bg-card px-6 py-3 text-base font-bold text-primary transition-colors hover:bg-primary/5";

export function ClubLink({
  path = "",
  children,
  className = linkClass,
  navigation = false,
  title,
  tabIndex,
  hash,
}: {
  path?: string;
  hash?: string;
  children: ReactNode;
  className?: string;
  navigation?: boolean;
  title?: string;
  tabIndex?: number;
}) {
  const { lang } = useClub();

  return (
    <Link
      to={hrefOf(lang, path)}
      {...(hash ? { hash } : {})}
      title={title}
      tabIndex={tabIndex}
      className={className}
      activeOptions={{ exact: !path, includeSearch: false, includeHash: false }}
      data-club-navigation={navigation || undefined}
    >
      {children}
    </Link>
  );
}

export const panelPage = "club-panel mx-auto max-w-2xl p-4 sm:p-8";

export function BackLink({ path, children }: { path: string; children: ReactNode }) {
  return (
    <ClubLink
      path={path}
      className="group -ms-2 inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-sm font-bold text-primary active:opacity-70"
    >
      <ArrowLeft
        className="size-4 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none rtl:-scale-x-100 rtl:group-hover:translate-x-0.5"
        aria-hidden="true"
      />
      {children}
    </ClubLink>
  );
}

export function NotFound({ children }: { children: ReactNode }) {
  return (
    <div data-center className="pt-20 text-center">
      <h1 className="text-2xl font-black text-balance text-primary sm:text-4xl">{children}</h1>
    </div>
  );
}

export function Heading({
  ar,
  en,
  attrs,
  children,
}: {
  ar: string;
  en: string;
  attrs?: ReturnType<typeof fallbackAttrs>;
  children?: ReactNode;
}) {
  const { lang } = useClub();

  return (
    <div className="mb-10 text-center">
      <h1 {...attrs} className="text-3xl font-black text-primary sm:text-5xl">
        {pick(lang, ar, en)}
      </h1>
      {children && (
        <div className="mx-auto mt-5 max-w-2xl text-base leading-loose text-muted-foreground">
          {children}
        </div>
      )}
    </div>
  );
}

export function Empty() {
  const { lang } = useClub();

  return (
    <p className="rounded-3xl border border-border bg-card p-10 text-center text-muted-foreground">
      {lang === "ar"
        ? "لم يُنشر محتوى في هذا القسم بعد."
        : "No content has been published here yet."}
    </p>
  );
}

export function ContentCard({
  item,
  kind,
  compact = false,
  preview = false,
  imagePreview,
}: {
  item: Content;
  kind: Exclude<ContentCollection, "members">;
  compact?: boolean;
  preview?: boolean;
  imagePreview?: string;
}) {
  const { lang, data } = useClub();
  const title = local(item, "title", lang);
  const image = imagePreview || contentImageUrls(item)[0];
  const partner = kind === "partners";
  const status = kind === "events" ? eventDisplayStatus(item) : undefined;

  return (
    <article className="club-card relative flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-card">
      <div
        className={`relative aspect-video w-full overflow-hidden ${partner ? "" : "image-outline"}`}
      >
        {!partner ? (
          <ContentImage
            src={image}
            alt={title}
            lang={lang}
            className="club-card-media h-full w-full object-cover"
          />
        ) : image ? (
          <img
            src={image}
            alt={title}
            loading="lazy"
            width={640}
            height={360}
            className="club-card-media club-partner-media h-full w-full object-contain p-6"
          />
        ) : (
          <div className="club-card-media flex h-full w-full items-center justify-center bg-brand-gradient">
            <img
              src={logo}
              alt=""
              aria-hidden="true"
              className="h-16 w-14 object-contain opacity-90 brightness-0 invert"
            />
          </div>
        )}
        {status && (
          <span className="absolute end-3 top-3 rounded-full bg-background/85 px-3 py-1 text-xs font-bold text-primary shadow-card backdrop-blur-sm">
            {status === "upcoming"
              ? lang === "ar"
                ? "قادمة"
                : "Upcoming"
              : lang === "ar"
                ? "سابقة"
                : "Past"}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-6">
        {item.date && (
          <time
            dateTime={item.date}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
          >
            <CalendarDays size={14} aria-hidden="true" />
            {item.date}
          </time>
        )}
        <h2 {...fallbackAttrs(item, "title", lang)} className="mt-2 text-xl font-extrabold">
          {!partner && !preview ? (
            <ClubLink
              path={itemPage(kind, item, data)}
              className="after:absolute after:inset-0 after:rounded-3xl focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary"
            >
              {title}
            </ClubLink>
          ) : (
            title
          )}
        </h2>
        {partner && (
          <p
            {...fallbackAttrs(item, "description", lang)}
            className={`mt-3 text-base leading-relaxed text-muted-foreground ${compact ? "line-clamp-2" : "line-clamp-3"}`}
          >
            {plainRichText(local(item, "description", lang))}
          </p>
        )}
        {partner ? (
          <div className="mt-auto pt-5">
            {local(item, "partnershipType", lang) && (
              <p
                {...fallbackAttrs(item, "partnershipType", lang)}
                className="mb-3 inline-flex rounded-full bg-brand-gradient-soft px-3 py-1 text-sm font-bold text-primary"
              >
                {local(item, "partnershipType", lang)}
              </p>
            )}
            {safeUrl(item.websiteUrl) && (
              <a
                href={safeUrl(item.websiteUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 font-bold text-primary"
              >
                {lang === "ar" ? "موقع الشريك" : "Visit partner"}
                <ExternalLink size={16} />
              </a>
            )}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export function ContentGrid({
  items,
  kind,
  compact = false,
}: {
  items: Content[];
  kind: Exclude<ContentCollection, "members">;
  compact?: boolean;
}) {
  return items.length ? (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item, index) => (
        <Reveal key={item.id} index={index}>
          <ContentCard item={item} kind={kind} compact={compact} />
        </Reveal>
      ))}
    </div>
  ) : (
    <Empty />
  );
}
