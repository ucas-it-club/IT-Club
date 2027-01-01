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

export async function translationErrorCode(response: unknown) {
  if (!(response instanceof Response)) return "network";
  if (response.status === 404) return "missing";
  if (response.status === 401) return "session";
  if (response.status === 403) return "forbidden";
  if (response.status === 429) return "busy";
  if (response.status === 413) return "size";
  const body = await response.json().catch(() => null);
  if (body?.code === "NOT_FOUND") return "missing";
  if (response.status === 503) return body?.error === "meter" ? "meter" : "setup";
  return "unavailable";
}

const messages = new Map<string, [string, string]>([
  [
    "missing",
    [
      "دالة الترجمة غير منشورة على Supabase. يمكنك إدخال النص الإنجليزي يدويًا.",
      "The translation function is not deployed on Supabase. You can enter English manually.",
    ],
  ],
  [
    "network",
    [
      "تعذّر الاتصال بخدمة الترجمة. تحقّق من الاتصال ومن نشر الدالة على Supabase.",
      "Cannot reach translation. Check your connection and the Supabase function deployment.",
    ],
  ],
  [
    "session",
    [
      "تعذّر التحقّق من الجلسة. احفظ تعديلاتك قبل تسجيل الدخول مجددًا.",
      "Session verification failed. Save your changes before signing in again.",
    ],
  ],
  [
    "forbidden",
    ["ليس لديك إذن بترجمة هذا المحتوى.", "You do not have permission to translate this content."],
  ],
  [
    "meter",
    [
      "تعذّر الوصول إلى عدّاد الترجمة. راجع إعدادات قاعدة البيانات.",
      "The usage meter is unavailable. Check the database setup.",
    ],
  ],
  [
    "setup",
    [
      "إعدادات خدمة الترجمة غير مكتملة. راجع إعدادات الدالة على Supabase.",
      "Translation setup is incomplete. Check the Supabase function settings.",
    ],
  ],
  [
    "size",
    [
      "النص طويل جدًا أو فيه تنسيقات كثيرة. لم يتغير النص.",
      "Text or formatting exceeds the translation limit. Text unchanged.",
    ],
  ],
  ["busy", ["خدمة الترجمة مشغولة. حاول لاحقًا.", "Translation service is busy. Try again later."]],
]);

export function translationMessage(code: string, ar: boolean) {
  return (
    messages.get(code)?.[ar ? 0 : 1] ??
    (ar
      ? "تعذّرت الترجمة. لم يتغير النص، حاول لاحقًا."
      : "Translation failed. Text unchanged. Try again later.")
  );
}
