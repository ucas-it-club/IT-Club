import type { Lang } from "./model";

type Noun = {
  ar: { one: string; two: string; few: string; many: string; other: string };
  en: readonly [one: string, many: string];
};

export const nouns = {
  member: {
    ar: { one: "عضو واحد", two: "عضوان", few: "أعضاء", many: "عضوًا", other: "عضو" },
    en: ["member", "members"],
  },
  event: {
    ar: { one: "فعالية واحدة", two: "فعاليتان", few: "فعاليات", many: "فعاليةً", other: "فعالية" },
    en: ["event", "events"],
  },
} as const satisfies Record<string, Noun>;

const arabic = new Intl.PluralRules("ar");

export function countOf(count: number, lang: Lang, noun: Noun) {
  if (lang === "en") return `${count} ${noun.en[count === 1 ? 0 : 1]}`;
  const form = arabic.select(count);
  if (form === "one" || form === "two") return noun.ar[form];
  return `${count} ${noun.ar[form === "few" || form === "many" ? form : "other"]}`;
}
