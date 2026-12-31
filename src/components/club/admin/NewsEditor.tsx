import { NewsDetail } from "../NewsDetail";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from "@/components/ui/select";
import { useState } from "react";
import { useClub } from "../club-context";
import { EditorForm, type EditorProps } from "./EditorForm";
import { ArticleFields, ArticlePreview } from "./ArticleFields";
import { articleData } from "./editor-save";

export function NewsEditor(props: EditorProps) {
  const { item } = props;
  const { lang } = useClub();
  const ar = lang === "ar";
  const [featured, setFeatured] = useState(item?.featured === true);
  const [publicationStatus, setPublicationStatus] = useState<"draft" | "published">(
    item?.publicationStatus || "draft",
  );

  return (
    <EditorForm
      {...props}
      kind="news"
      article
      extraFields={[{ key: "date", ar: "تاريخ الخبر", en: "News date", type: "date" }]}
      onSave={async (input) => {
        await input.persist({ ...input.value, ...articleData(input), publicationStatus, featured });
        return undefined;
      }}
      renderPreview={(previewItem, _draft, preview) => (
        <ArticlePreview articleKind="news" previewItem={previewItem} preview={preview}>
          <NewsDetail news={previewItem} lang={lang} previewImage={preview} />
        </ArticlePreview>
      )}
      footer={(markDirty) => (
        <div className="space-y-4">
          <label className="block">
            <span className="mb-2 block">{ar ? "حالة النشر" : "Publication status"}</span>
            <Select
              value={publicationStatus}
              onValueChange={(value) => {
                if (value === "draft" || value === "published") {
                  setPublicationStatus(value);
                  markDirty();
                }
              }}
              dir={ar ? "rtl" : "ltr"}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="draft">
                    {ar ? "مسودة — غير ظاهرة للزوار" : "Draft — private"}
                  </SelectItem>
                  <SelectItem value="published">
                    {ar ? "منشور — ظاهر للزوار" : "Published — public"}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="featured"
              checked={featured}
              onChange={(event) => {
                setFeatured(event.target.checked);
                markDirty();
              }}
            />
            {ar ? "تمييز الخبر في الصفحة الرئيسية" : "Feature on the home page"}
          </label>
        </div>
      )}
    >
      {() => <ArticleFields item={item} />}
    </EditorForm>
  );
}
