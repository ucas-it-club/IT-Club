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

export function planTranslation(
  values: Values,
  previous: object = {},
  cache: ReadonlyMap<string, string> = new Map(),
) {
  const candidates = Object.entries(limits).filter(
    ([name]) => name + "_en" in values && plainRichText(values[name])?.trim(),
  );
  const pairs = candidates.filter(
    ([key]) =>
      !plainRichText(values[key + "_en"]).trim() || values[key] !== Reflect.get(previous, key),
  );
  const sources = Object.fromEntries(pairs.map(([name]) => [name, values[name]!]));
  const missing = new Set<string>();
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
    if (!cache.has(value)) missing.add(value);
    return value;
  });
  const text = [...missing];
  return {
    text,
    sources,
    hasSource: candidates.length > 0,
    needsTranslation: pairs.length > 0,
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
      const entries = new Map(cache);
      text.forEach((value, i) => entries.set(value, translations[i]));
      const patch = mapFields((value) => entries.get(value)!);
      if (pairs.some(([name, max]) => patch[name + "_en"]!.length > max)) throw new Error("size");
      return patch;
    },
  };
}
