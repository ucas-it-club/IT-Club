import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Languages, LoaderCircle } from "lucide-react";
import { BrandButton } from "../BrandButton";
import { supabase } from "@/lib/club/supabase";
import type { Content, ContentCollection } from "@/lib/club/model";
import { planTranslation } from "./translate-content";

type Props = {
  ar: boolean;
  kind: ContentCollection;
  initial: Content | null;
  disabled: boolean;
  pending: boolean;
  onPending: (value: boolean) => void;
  onTranslated: (patch: Record<string, string>) => void;
};

function readFields(form: HTMLFormElement) {
  const values: Record<string, string> = {};
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") values[name] = value;
  }
  return values;
}

type Period = { requests: number; characters: number };
type Usage = { day: Period; month: Period };
async function translate(
  kind: ContentCollection,
  text?: string[],
): Promise<{ translations?: unknown; usage: Usage }> {
  const { data, error } = await supabase().functions.invoke("translate-content", {
    body: text ? { kind, text } : { kind, action: "usage" },
  });
  if (error) {
    const response = error.context;
    const code =
      response instanceof Response ? (await response.json().catch(() => null))?.error : null;
    throw new Error(code || "unavailable");
  }
  for (const totals of [data?.usage?.day, data?.usage?.month]) {
    if (!Number.isSafeInteger(totals?.requests) || !Number.isSafeInteger(totals?.characters))
      throw new Error("meter");
  }
  return data;
}

export function TranslateButton({
  ar,
  kind,
  initial,
  disabled,
  pending,
  onPending,
  onTranslated,
}: Props) {
  const [notice, setNotice] = useState("");
  const previous = useRef<object>(initial ?? {});
  const cache = useRef(new Map<string, string>());
  const queryClient = useQueryClient();
  const queryKey = ["club-admin", "translation-usage", kind];
  const { data: usage } = useQuery({
    queryKey,
    queryFn: async () => (await translate(kind)).usage,
    staleTime: 30000,
    retry: false,
  });
  function format(period: Period) {
    const locale = ar ? "ar" : "en";
    const requests = period.requests.toLocaleString(locale);
    const characters = period.characters.toLocaleString(locale);
    return ar
      ? requests + " طلبات · " + characters + " حرف"
      : requests + " requests · " + characters + " characters";
  }
  async function run(form: HTMLFormElement) {
    if (disabled || pending) return;
    const plan = planTranslation(readFields(form), previous.current, cache.current);
    if (!plan.hasSource) {
      setNotice(ar ? "أدخل نصًا عربيًا أولًا." : "Enter Arabic text first.");
      return;
    }
    if (!plan.needsTranslation) {
      setNotice(
        ar ? "لا توجد حقول جديدة أو معدّلة للترجمة." : "No new or changed fields to translate.",
      );
      return;
    }
    if (
      plan.overwrite &&
      !window.confirm(
        ar
          ? "سيتم استبدال الترجمة الإنجليزية للحقول المعدّلة فقط. هل تريد المتابعة؟"
          : "Replace existing English text for changed fields?",
      )
    )
      return;
    setNotice("");
    onPending(true);
    try {
      if (plan.text.length > 50) throw new Error("size");
      let result: unknown = [];
      if (plan.text.length) {
        const response = await translate(kind, plan.text);
        result = response.translations;
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData(queryKey, response.usage);
      }
      if (!form.isConnected) return;
      const patch = plan.finish(result);
      if (Array.isArray(result)) {
        plan.text.forEach((value, i) => cache.current.set(value, result[i]));
      }
      if (!plan.current(readFields(form))) {
        setNotice(
          ar
            ? "تغيّر النص أثناء الترجمة. احتفظنا بتعديلاتك، حاول مجددًا."
            : "Text changed while translating. Your edits were kept. Try again.",
        );
        return;
      }
      for (const [name, value] of Object.entries(patch)) {
        if (name === "description_en") continue;
        const field = form.elements.namedItem(name);
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
          field.value = value;
      }
      previous.current = { ...previous.current, ...plan.sources };
      onTranslated(patch);
      setNotice(
        ar
          ? "تمت الترجمة. راجع النص الإنجليزي قبل الحفظ."
          : "Translated. Review the English text before saving.",
      );
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey });
      const code = error instanceof Error ? error.message : "";
      if (code === "size")
        setNotice(
          ar
            ? "النص طويل جدًا أو فيه تنسيقات كثيرة. لم يتغير النص."
            : "Text or formatting exceeds the translation limit. Text unchanged.",
        );
      else if (code === "busy")
        setNotice(
          ar
            ? "خدمة الترجمة مشغولة. حاول لاحقًا."
            : "Translation service is busy. Try again later.",
        );
      else
        setNotice(
          ar
            ? "تعذّرت الترجمة. لم يتغير النص، حاول لاحقًا."
            : "Translation failed. Text unchanged. Try again later.",
        );
    } finally {
      onPending(false);
    }
  }

  const Icon = pending ? LoaderCircle : Languages;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <BrandButton
        type="button"
        variant="outline"
        disabled={disabled || pending}
        aria-busy={pending}
        onClick={(e) => {
          if (e.currentTarget.form) void run(e.currentTarget.form);
        }}
      >
        <Icon size={17} aria-hidden="true" className={pending ? "motion-safe:animate-spin" : ""} />
        {pending
          ? ar
            ? "جارٍ الترجمة…"
            : "Translating…"
          : ar
            ? "ترجمة إلى الإنجليزية"
            : "Translate to English"}
      </BrandButton>
      <span className="text-sm text-muted-foreground" role="status">
        {notice ||
          (ar
            ? "تُرسل النصوص العربية إلى Cloudflare Workers AI عند الضغط فقط."
            : "Arabic text is sent to Cloudflare Workers AI only when you click.")}
      </span>
      {usage && (
        <div className="flex w-full flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground tabular-nums">
          <span>{ar ? "استخدام النادي (UTC)" : "Club usage (UTC)"}</span>
          <span>
            {ar ? "اليوم · " : "Today · "}
            {format(usage.day)}
          </span>
          <span>
            {ar ? "هذا الشهر · " : "This month · "}
            {format(usage.month)}
          </span>
        </div>
      )}
    </div>
  );
}
