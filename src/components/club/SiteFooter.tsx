import { Link } from "@tanstack/react-router";
import { Facebook, Github, Instagram, Linkedin, Mail } from "lucide-react";
import logo from "@/assets/ucas-logo.webp";
import { useClub } from "./club-context";
import { safeUrl } from "@/lib/club/model";
import { inks, motto } from "@/lib/club/motto";
import { hrefOf } from "@/lib/club/paths";
import { rememberFeedbackSource } from "@/lib/club/feedback";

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

const item = "club-sheen-text inline-flex min-h-11 items-center lg:min-h-8";
const icon =
  "inline-flex size-11 items-center justify-center text-muted-foreground transition-colors hover:text-primary";

export function SiteFooter() {
  const { lang, settings } = useClub();
  const ar = lang === "ar";
  const email = settings.email?.trim();
  const links = socials.filter(([key]) => safeUrl(settings[key]));

  return (
    <footer className="mt-20 border-t border-border bg-brand-gradient-soft text-foreground">
      <div className="mx-auto max-w-6xl px-4 py-3 lg:py-9">
        <div className="flex flex-col items-start gap-x-6 gap-y-1 md:flex-row md:flex-wrap md:items-center md:justify-between">
          <div className="flex min-h-11 items-center gap-2">
            <img src={logo} alt="" width={40} height={40} className="size-10 object-contain" />
            <div>
              <p className="font-black leading-tight">
                <span dir="ltr">UCAS IT CLUB</span>
              </p>
              <p className="flex flex-wrap gap-x-1.5 text-sm font-black">
                {motto[lang].map((word, index) => (
                  <span key={word} className={inks[index]}>
                    {word}
                  </span>
                ))}
              </p>
            </div>
          </div>

          <ul className="-mx-3 flex flex-wrap">
            {links.map(([key, Icon, a, e]) => (
              <li key={key}>
                <a
                  href={safeUrl(settings[key])}
                  target="_blank"
                  rel="noopener noreferrer me"
                  aria-label={ar ? a : e}
                  title={ar ? a : e}
                  className={icon}
                >
                  <Icon size={20} aria-hidden="true" />
                </a>
              </li>
            ))}
            {email && (
              <li>
                <a href={`mailto:${email}`} aria-label={email} title={email} className={icon}>
                  <Mail size={20} aria-hidden="true" />
                </a>
              </li>
            )}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 text-sm text-[color-mix(in_oklab,var(--muted-foreground),var(--foreground)_20%)] lg:mt-6">
          <div className="flex flex-wrap items-center gap-x-4">
            <p>© {new Date().getFullYear()}</p>
            <Link to={hrefOf(lang, "privacy")} className={item}>
              {ar ? "الخصوصية والكوكيز" : "Privacy & cookies"}
            </Link>
            <Link to={hrefOf(lang, "feedback")} onClick={rememberFeedbackSource} className={item}>
              {ar ? "ملاحظات على الموقع" : "Site feedback"}
            </Link>
          </div>
          <p className="py-1">
            {ar ? "تصميم وتطوير " : "Made by "}
            {credits.map(([url, a, e], index) => (
              <span key={url}>
                {index > 0 && " · "}
                <a href={url} target="_blank" rel="noopener noreferrer" className="club-sheen-text">
                  {ar ? a : e}
                </a>
              </span>
            ))}
          </p>
        </div>
      </div>
    </footer>
  );
}
