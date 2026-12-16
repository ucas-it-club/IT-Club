import type { ComponentType } from "react";
import { ArrowUpLeft, ArrowUpRight, Facebook, Instagram, Linkedin, Mail } from "lucide-react";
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
      <PageHero
        title={["تواصل معنا", "Contact us"]}
        titleId="contact-heading"
        current={
          <header className="contact-head">
            <h1 id="contact-heading">{ar ? "خلّينا على تواصل" : "Let’s stay in touch"}</h1>
          </header>
        }
      />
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
      <p className="contact-feedback">
        {ar
          ? "مشكلة في الموقع أو فكرة لتحسينه؟ "
          : "Something wrong on the site, or an idea to improve it? "}
        <Link to={hrefOf(lang, "feedback")} onClick={rememberFeedbackSource}>
          {ar ? "أرسل ملاحظة على الموقع" : "Send site feedback"}
        </Link>
      </p>
    </section>
  );
}
