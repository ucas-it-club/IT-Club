import { Pause, Play } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { useClub } from "./club-context";
import { HomeStories, Story } from "./HomeNews";
import { PrototypeBar } from "./PrototypeBar";
import type { StoryAreaProps } from "./StoryArea";
import "./story-prototype.css";

const options = [
  { id: "a", ar: "A. كبيرة وبطاقتان", en: "A. One large, two small" },
  { id: "b", ar: "B. شريط متحرك", en: "B. Moving strip" },
  { id: "c", ar: "C. ثلاث بطاقات ثابتة", en: "C. Three still cards" },
  { id: "now", ar: "الحالية", en: "Current" },
] as const;

export function StoryTrial(props: StoryAreaProps) {
  const { lang } = useClub();
  const ar = lang === "ar";
  const [cards, setCards] = useState("a");
  const { kind, items, title } = props;
  const current = <HomeStories {...props} single />;

  return (
    <>
      {cards === "now" || !items.length ? (
        current
      ) : (
        <>
          <div className="lg:hidden">{current}</div>
          <div className="story-trial hidden lg:block">
            <h2 className="club-rule mb-6 text-2xl font-black">{title}</h2>
            {cards === "a" && <HomeStories {...props} />}
            {cards === "b" && <Strip {...props} />}
            {cards === "c" && (
              <div className="grid grid-cols-3 gap-4">
                {items.slice(0, 3).map((item) => (
                  <Story key={item.id} item={item} kind={kind} eager />
                ))}
              </div>
            )}
          </div>
        </>
      )}
      <PrototypeBar
        param="cards"
        options={options}
        value={cards}
        onChange={setCards}
        question={ar ? "أي شكل للبطاقات؟" : "Which card layout?"}
        ar={ar}
      />
    </>
  );
}

function Strip({ kind, items }: StoryAreaProps) {
  const { lang } = useClub();
  const ar = lang === "ar";
  const [paused, setPaused] = useState(false);
  const half = Array.from({ length: Math.ceil(6 / items.length) }, () => items).flat();

  return (
    <div
      className="story-strip"
      data-ar={ar ? "" : undefined}
      data-paused={paused ? "" : undefined}
    >
      <div className="story-strip-view" dir="ltr">
        <ul className="story-strip-track" style={{ "--n": half.length } as CSSProperties}>
          {[...half, ...half].map((item, i) => (
            <li
              key={i}
              dir={ar ? "rtl" : "ltr"}
              aria-hidden={i >= items.length || undefined}
              ref={(node) => {
                if (i >= items.length) node?.querySelector("a")?.setAttribute("tabindex", "-1");
              }}
            >
              <Story item={item} kind={kind} hero eager />
            </li>
          ))}
        </ul>
      </div>
      <button
        type="button"
        className="hs-btn story-strip-pause"
        onClick={() => setPaused(!paused)}
        aria-label={paused ? (ar ? "تشغيل" : "Play") : ar ? "إيقاف" : "Pause"}
      >
        {paused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
