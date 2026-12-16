import type { ReactNode } from "react";
import { inLang, type Pair } from "@/lib/club/model";
import { BracketTitle } from "./BracketTitle";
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
    <header className="team-hero">
      <BracketTitle {...(titleId ? { id: titleId } : {})} ar={lang === "ar"}>
        {inLang(lang)(title)}
      </BracketTitle>
      {intro && <p>{intro}</p>}
    </header>
  );
}
