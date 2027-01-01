import { RichTextEditor } from "../RichTextEditor";
import { type Content } from "@/lib/club/model";
import { Input } from "@/components/ui/input";
export type ContentEditorField = {
  key: keyof Content;
  ar: string;
  en: string;
  type: string;
};

export function ContentFields({
  translation,
  ar,
  item,
  extraFields,
  onDirty,
  onDescriptionChange,
}: {
  ar: boolean;
  translation: { revision: number; description: string };
  item: Content | null;
  extraFields: readonly ContentEditorField[];
  onDirty: () => void;
  onDescriptionChange: (key: "description" | "description_en", value: string) => void;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {(
        [
          ["title", "العنوان بالعربية", "Title in Arabic"],
          ["title_en", "العنوان بالإنجليزية", "Title in English"],
          ["description", "الوصف بالعربية", "Description in Arabic"],
          ["description_en", "الوصف بالإنجليزية", "Description in English"],
        ] as const
      ).map(([key, a, en]) => (
        <label key={key} className="block text-sm font-bold">
          <span className="mb-2 block">{ar ? a : en}</span>
          {key === "description" || key === "description_en" ? (
            <RichTextEditor
              key={key === "description_en" ? translation.revision : key}
              name={key}
              required
              defaultValue={
                key === "description_en" && translation.revision
                  ? translation.description
                  : item?.[key] || ""
              }
              dir={key.endsWith("_en") ? "ltr" : "rtl"}
              onDirty={onDirty}
              onValueChange={(value) => onDescriptionChange(key, value)}
            />
          ) : (
            <Input
              name={key}
              required
              minLength={2}
              maxLength={200}
              defaultValue={item?.[key] || ""}
              dir={key.endsWith("_en") ? "ltr" : "rtl"}
            />
          )}
        </label>
      ))}
      {extraFields.map(({ key, ar: arabic, en, type }) => (
        <label key={key} className="block text-sm font-bold">
          <span className="mb-2 block">{ar ? arabic : en}</span>
          <Input
            name={key}
            type={type}
            required={type === "date" || type === "number"}
            min={type === "number" ? 2000 : undefined}
            max={type === "number" ? 2100 : undefined}
            defaultValue={String(item?.[key] || (key === "year" ? new Date().getFullYear() : ""))}
          />
        </label>
      ))}
    </div>
  );
}
