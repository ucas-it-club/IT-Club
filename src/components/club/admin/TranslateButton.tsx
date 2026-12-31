import { useState } from "react";
import { Languages, LoaderCircle } from "lucide-react";
import { BrandButton } from "../BrandButton";
import { supabase } from "@/lib/club/supabase";
import type { ContentCollection } from "@/lib/club/model";
import { planTranslation } from "./translate-content";

type Props = {
  ar: boolean;
  kind: ContentCollection;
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

async function translate(kind: ContentCollection, text: string[]) {
  const { data, error } = await supabase().functions.invoke("translate-content", {
    body: { kind, text },
  });
  if (error) {
    const response = error.context;
    const code =
      response instanceof Response ? (await response.json().catch(() => null))?.error : null;
    throw new Error(code || "unavailable");
  }
  return data?.translations;
}

export function TranslateButton({ ar, kind, disabled, pending, onPending, onTranslated }: Props) {
  const [notice, setNotice] = useState("");
  async function run(form: HTMLFormElement) {
    if (disabled || pending) return;
    const plan = planTranslation(readFields(form));
    if (!plan.text.length) {
      setNotice(ar ? "أدخل نصًا عربيًا أولًا." : "Enter Arabic text first.");
      return;
    }
    if (
      plan.overwrite &&
      !window.confirm(
        ar
          ? "سيتم استبدال النص الإنجليزي للحقول التي تحتوي على نص عربي. هل تريد المتابعة؟"
          : "Replace existing English text for fields with Arabic content?",
      )
    )
      return;
    setNotice("");
    onPending(true);
    try {
      if (plan.text.length > 50) throw new Error("size");
      const result = await translate(kind, plan.text);
      if (!form.isConnected) return;
      if (!plan.current(readFields(form))) {
        setNotice(
          ar
            ? "تغيّر النص أثناء الترجمة. احتفظنا بتعديلاتك، حاول مجددًا."
            : "Text changed while translating. Your edits were kept. Try again.",
        );
        return;
      }
      const patch = plan.finish(result);
      for (const [name, value] of Object.entries(patch)) {
        if (name === "description_en") continue;
        const field = form.elements.namedItem(name);
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
          field.value = value;
      }
      onTranslated(patch);
      setNotice(
        ar
          ? "تمت الترجمة. راجع النص الإنجليزي قبل الحفظ."
          : "Translated. Review the English text before saving.",
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "quota")
        setNotice(
          ar ? "نفدت حصة الترجمة. لم يتغير النص." : "Translation quota reached. Text unchanged.",
        );
      else if (code === "size")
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
            ? "تُرسل النصوص العربية إلى DeepL عند الضغط فقط."
            : "Arabic text is sent to DeepL only when you click.")}
      </span>
    </div>
  );
}
