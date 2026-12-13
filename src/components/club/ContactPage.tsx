import type { ComponentType } from "react";
import { ArrowUpLeft, ArrowUpRight, Facebook, Instagram, Linkedin, Mail } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useClub } from "./club-context";
import { inLang } from "@/lib/club/model";
import { hrefOf } from "@/lib/club/paths";
import { rememberFeedbackSource } from "@/lib/club/feedback";

type Channel = {
  key: string;
  name: [string, string];
  handle: string;
  Icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
  href: string;
  action: [string, string];
};

const channels: Channel[] = [
  {
    key: "instagram",
    name: ["إنستغرام", "Instagram"],
    handle: "@ucas.it.club",
    Icon: Instagram,
    href: "https://ig.me/m/ucas.it.club",
    action: ["راسلنا", "Message us"],
  },
  {
    key: "facebook",
    name: ["فيسبوك", "Facebook"],
    handle: "Ucas IT Club | Gaza",
    Icon: Facebook,
    href: "https://m.me/61586651370844",
    action: ["راسلنا", "Message us"],
  },
  {
    key: "linkedin",
    name: ["لينكدإن", "LinkedIn"],
    handle: "ucas-it-club",
    Icon: Linkedin,
    href: "https://www.linkedin.com/company/ucas-it-club/",
    action: ["افتح الصفحة", "Open our page"],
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
          name: ["البريد الإلكتروني", "Email"],
          handle: email,
          Icon: Mail,
          href: `mailto:${email}`,
          action: ["اكتب لنا", "Write to us"],
        },
      ]
    : channels;

  return (
    <section className="contact" aria-labelledby="contact-heading">
      <header className="contact-head">
        <h1 id="contact-heading">{ar ? "خلّينا على تواصل" : "Let’s stay in touch"}</h1>
      </header>
      <ul className="contact-rows">
        {rows.map(({ key, name, handle, Icon, href, action }) => (
          <li key={key} className={`contact-row contact-row-${key}`}>
            <a
              href={href}
              {...(key === "email" ? {} : { target: "_blank", rel: "noopener noreferrer" })}
              className="contact-row-link"
            >
              <Icon size={24} aria-hidden />
              <span className="contact-row-text">
                <span className="contact-row-name">{t(name)}</span>
                <span className="contact-row-handle" dir="ltr">
                  {handle}
                </span>
              </span>
              <span className="contact-row-action">
                {t(action)}
                <Arrow size={16} aria-hidden />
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
