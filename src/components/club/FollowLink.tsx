import { Link } from "@tanstack/react-router";
import { Instagram } from "lucide-react";
import type { Lang } from "@/lib/club/model";
import { hrefOf } from "@/lib/club/paths";
import { brandButtonClass } from "./brand-button-styles";

export function FollowLink({ instagram, lang }: { instagram: string | undefined; lang: Lang }) {
  const ar = lang === "ar";
  const className = brandButtonClass("primary", "lg");

  return instagram ? (
    <a href={instagram} target="_blank" rel="noopener noreferrer" className={className}>
      <Instagram size={20} aria-hidden="true" />
      {ar ? "تابعنا على إنستغرام" : "Follow us on Instagram"}
    </a>
  ) : (
    <Link to={hrefOf(lang, "contact")} className={className}>
      {ar ? "تواصل معنا" : "Contact us"}
    </Link>
  );
}
