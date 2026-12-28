import { Textarea } from "@/components/ui/textarea";
import { ContentCard } from "../ClubContent";
import { useClub } from "../club-context";
import type { Content } from "@/lib/club/model";
import type { ReactNode } from "react";

export function ArticleFields({ item }: { item: Content | null }) {
  const ar = useClub().lang === "ar";
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {(
        [
          ["summary", "ملخص قصير بالعربية (اختياري)", "Short summary in Arabic (optional)"],
          ["summary_en", "ملخص قصير بالإنجليزية (اختياري)", "Short summary in English (optional)"],
        ] as const
      ).map(([key, a, en]) => (
        <label key={key} className="block text-sm font-bold">
          <span className="mb-2 block">{ar ? a : en}</span>
          <Textarea
            name={key}
            maxLength={300}
            rows={2}
            defaultValue={item?.[key] || ""}
            dir={key.endsWith("_en") ? "ltr" : "rtl"}
          />
        </label>
      ))}
      <p className="text-sm text-muted-foreground sm:col-span-2">
        {ar
          ? "يظهر في نتائج البحث وعند مشاركة الرابط، ويُفضّل ألا يتجاوز 155 حرفًا. إن تُرك فارغًا يُستخدم أول الوصف."
          : "Shown in search results and link previews; about 155 characters reads best. If empty, the start of the description is used."}
      </p>
    </div>
  );
}

export function ArticlePreview({
  previewItem,
  preview,
  articleKind,
  children,
}: {
  previewItem: Content;
  preview: string;
  articleKind: "events" | "news";
  children: ReactNode;
}) {
  const ar = useClub().lang === "ar";
  return (
    <>
      <div>
        <h4 className="mb-3 font-bold">{ar ? "بطاقة العرض" : "Listing card"}</h4>
        <div className="max-w-xl">
          <ContentCard item={previewItem} kind={articleKind} preview imagePreview={preview} />
        </div>
      </div>
      <div>
        <h4 className="mb-3 font-bold">{ar ? "صفحة التفاصيل" : "Details page"}</h4>
        {children}{" "}
      </div>
    </>
  );
}
