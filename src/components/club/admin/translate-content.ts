import { mapRichText, plainRichText } from "@/lib/club/rich-text";

const limits = {
  title: 200,
  description: 20000,
  summary: 300,
  eventType: 100,
  role: 200,
  partnershipType: 200,
};
type Values = Record<string, string>;

export function planTranslation(values: Values) {
  const pairs = Object.entries(limits).filter(
    ([name]) => name + "_en" in values && plainRichText(values[name])?.trim(),
  );
  const text: string[] = [];
  function mapFields(translate: (value: string) => string) {
    const patch: Values = {};
    for (const [name] of pairs) {
      const source = values[name]!;
      patch[name + "_en"] =
        name === "description"
          ? mapRichText(source, (part) =>
              part.trim() ? part.replace(part.trim(), () => translate(part.trim())) : part,
            )
          : translate(source.trim());
    }
    return patch;
  }
  mapFields((value) => {
    text.push(value);
    return value;
  });
  return {
    text,
    overwrite: pairs.some(([key]) => Boolean(plainRichText(values[key + "_en"]).trim())),
    current: (next: Values) =>
      pairs.every(
        ([key]) => next[key] === values[key] && next[key + "_en"] === values[key + "_en"],
      ),
    finish(translations: unknown) {
      if (
        !Array.isArray(translations) ||
        translations.length !== text.length ||
        translations.some((t) => typeof t !== "string" || !t.trim())
      )
        throw new Error("invalid");
      let index = 0;
      const patch = mapFields(() => translations[index++]);
      if (pairs.some(([name, max]) => patch[name + "_en"]!.length > max)) throw new Error("size");
      return patch;
    },
  };
}
