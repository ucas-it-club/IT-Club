import type { ReactNode } from "react";
import bracketLeft from "@/assets/logo/bracket-left.webp";
import bracketRight from "@/assets/logo/bracket-right.webp";
import { inLang, type Pair } from "@/lib/club/model";
import { useClub } from "./club-context";

export function PageHero({
  title,
  titleId,
  intro,
}: {
  title: Pair;
  titleId?: string;
  intro?: ReactNode;
}) {
  const { lang } = useClub();

  return (
    <header className="page-hero">
      <div className="page-title" dir="ltr">
        <img src={bracketLeft} alt="" width={151} height={265} />
        <h1 id={titleId} dir={lang === "ar" ? "rtl" : "ltr"}>
          {inLang(lang)(title)}
        </h1>
        <img src={bracketRight} alt="" width={148} height={254} />
      </div>
      {intro && <p>{intro}</p>}
    </header>
  );
}
