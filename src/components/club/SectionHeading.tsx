import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ContentCollection } from "@/lib/club/model";
import { useClub } from "./club-context";
import { ClubLink } from "./ClubContent";
import { Reveal } from "./Reveal";

export function SectionHeading({
  id,
  title,
  path,
  label,
}: {
  id?: string;
  title: string;
  path: ContentCollection;
  label?: string | undefined;
}) {
  const { lang } = useClub();
  const Arrow = lang === "ar" ? ArrowLeft : ArrowRight;

  return (
    <Reveal>
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
        <h2 id={id} className="club-rule text-2xl font-black">
          {title}
        </h2>
        {label && (
          <ClubLink
            path={path}
            className="inline-flex items-center gap-2 text-sm font-bold text-primary max-sm:min-h-11"
          >
            {label}
            <Arrow size={16} aria-hidden="true" />
          </ClubLink>
        )}
      </div>
    </Reveal>
  );
}
