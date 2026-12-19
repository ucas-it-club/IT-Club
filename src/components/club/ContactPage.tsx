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
import { inLang, type Pair } from "@/lib/club/model";

type Channel = {
  key: string;
  name: Pair | string;
  Icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
  href: string;
  action: Pair;
  note: Pair;
};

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

export function ContactPage() {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  const t = inLang(lang);
  const email = settings.email?.trim();
  const Arrow = ar ? ArrowUpLeft : ArrowUpRight;
  const Inward = ar ? ArrowLeft : ArrowRight;
  const toFeedback = { to: hrefOf(lang, "feedback"), onClick: rememberFeedbackSource };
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
        {rows.map(({ key, name, Icon, href, action, note }) => (
          <li key={key} className={`contact-row contact-row-${key}`}>
            <a
              href={href}
              {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="contact-row-link"
            >
              <Icon size={28} aria-hidden />
              <span className="contact-row-text">
                {typeof name === "string" ? (
                  <span className="contact-row-name" dir="ltr">
                    {name}
                  </span>
                ) : (
                  <span className="contact-row-name">{t(name)}</span>
                )}
                <span className="contact-row-note">{t(note)}</span>
              </span>
              <span className="contact-row-action">
                {t(action)}
                <Arrow size={18} aria-hidden />
              </span>
            </a>
          </li>
        ))}
      </ul>
      <ul className="contact-rows contact-rows-site">
        <li className="contact-row contact-row-feedback">
          <Link {...toFeedback} className="contact-row-link">
            <MessageSquareWarning size={28} aria-hidden />
            <span className="contact-row-text">
              <span className="contact-row-name">
                {ar ? "ملاحظات على الموقع" : "Site feedback"}
              </span>
              <span className="contact-row-note">
                {ar ? "مشكلة في الموقع أو فكرة لتحسينه" : "A problem on the site, or an idea"}
              </span>
            </span>
            <span className="contact-row-action">
              {ar ? "أرسل ملاحظة" : "Send feedback"}
              <Inward size={18} aria-hidden />
            </span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
