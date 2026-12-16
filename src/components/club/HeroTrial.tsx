import { useState, type ReactNode } from "react";
import { inLang, type Pair } from "@/lib/club/model";
import { BracketTitle } from "./BracketTitle";
import { useClub } from "./club-context";
import { PrototypeBar } from "./PrototypeBar";
import "./hero-prototype.css";

export type HeroProps = { title: Pair; titleId?: string; intro?: ReactNode; current: ReactNode };

const options = [
  { id: "full", ar: "A. مثل صفحة الفريق", en: "A. Like the Team page" },
  { id: "compact", ar: "B. أصغر", en: "B. Compact" },
  { id: "side", ar: "C. العنوان على الجانب", en: "C. Title to the side" },
  { id: "now", ar: "الحالية", en: "Current" },
] as const;

export function HeroTrial({ title, titleId, intro, current }: HeroProps) {
  const { lang } = useClub();
  const ar = lang === "ar";
  const [hero, setHero] = useState("full");

  return (
    <>
      {hero === "now" ? (
        current
      ) : (
        <header className="team-hero hero-trial" data-hero={hero}>
          <BracketTitle {...(titleId ? { id: titleId } : {})} ar={ar}>
            {inLang(lang)(title)}
          </BracketTitle>
          {intro && <p>{intro}</p>}
        </header>
      )}
      <PrototypeBar
        param="hero"
        options={options}
        value={hero}
        onChange={setHero}
        question={ar ? "أي ترويسة للصفحة؟" : "Which page heading?"}
        ar={ar}
      />
    </>
  );
}
