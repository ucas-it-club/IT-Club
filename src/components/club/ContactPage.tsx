import type { ComponentType } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  Facebook,
  Instagram,
  Linkedin,
  Mail,
  MessageSquareWarning,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useClub } from "./club-context";
import { PageHero } from "./PageHero";
import { hrefOf } from "@/lib/club/paths";
import { rememberFeedbackSource } from "@/lib/club/feedback";
import { inLang, type Lang, type Pair } from "@/lib/club/model";

type Icon = ComponentType<{ size?: number; "aria-hidden"?: boolean }>;

type Row = {
  key: string;
  name: Pair | string;
  Icon: Icon;
  action: Pair;
  note: Pair;
};

type Channel = Row & { href: string };

const channels: Channel[] = [
  {
    key: "instagram",
    name: ["إنستغرام", "Instagram"],
    Icon: Instagram,
    href: "https://ig.me/m/ucas.it.club",
    action: ["راسلنا", "Message us"],
    note: ["قرّب من أجواء النادي", "Get closer to club life"],
  },
  {
    key: "facebook",
    name: ["فيسبوك", "Facebook"],
    Icon: Facebook,
    href: "https://m.me/61586651370844",
    action: ["راسلنا", "Message us"],
    note: ["خلّينا نسمع منك", "We would love to hear from you"],
  },
  {
    key: "linkedin",
    name: ["لينكدإن", "LinkedIn"],
    Icon: Linkedin,
    href: "https://www.linkedin.com/company/ucas-it-club/",
    action: ["افتح الصفحة", "Open our page"],
    note: ["نتواصل ونشارك الفرص", "Connect and share opportunities"],
  },
];

const feedback: Row = {
  key: "feedback",
  name: ["ملاحظات على الموقع", "Site feedback"],
  Icon: MessageSquareWarning,
  action: ["أرسل ملاحظة", "Send feedback"],
  note: ["مشكلة في الموقع أو فكرة لتحسينه", "A problem on the site, or an idea"],
};

function RowContent({ row, Arrow, lang }: { row: Row; Arrow: Icon; lang: Lang }) {
  const t = inLang(lang);
  return (
    <>
      <row.Icon size={28} aria-hidden />
      <span className="contact-row-text">
        {typeof row.name === "string" ? (
          <span className="contact-row-name" dir="ltr">
            {row.name}
          </span>
        ) : (
          <span className="contact-row-name">{t(row.name)}</span>
        )}
        <span className="contact-row-note">{t(row.note)}</span>
      </span>
      <span className="contact-row-action">
        {t(row.action)}
        <Arrow size={18} aria-hidden />
      </span>
    </>
  );
}

export function ContactPage() {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  const email = settings.email?.trim();
  const rows: Channel[] = email
    ? [
        ...channels,
        {
          key: "email",
          name: email,
          Icon: Mail,
          href: `mailto:${email}`,
          action: ["اكتب لنا", "Write to us"],
          note: ["لأي سؤال أو فكرة", "For any question or idea"],
        },
      ]
    : channels;

  return (
    <section className="contact" aria-labelledby="contact-heading">
      <PageHero title={["تواصل معنا", "Contact us"]} titleId="contact-heading" />
      <ul className="contact-rows">
        {rows.map((row) => (
          <li key={row.key} className={`contact-row contact-row-${row.key}`}>
            <a
              href={row.href}
              {...(row.href.startsWith("http")
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
              className="contact-row-link"
            >
              <RowContent row={row} Arrow={ar ? ArrowUpLeft : ArrowUpRight} lang={lang} />
            </a>
          </li>
        ))}
      </ul>
      <ul className="contact-rows contact-rows-site">
        <li className="contact-row contact-row-feedback">
          <Link
            to={hrefOf(lang, "feedback")}
            onClick={rememberFeedbackSource}
            className="contact-row-link"
          >
            <RowContent row={feedback} Arrow={ar ? ArrowLeft : ArrowRight} lang={lang} />
          </Link>
        </li>
      </ul>
    </section>
  );
}
