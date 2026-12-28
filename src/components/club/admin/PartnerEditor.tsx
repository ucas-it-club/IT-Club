import { ContentCard } from "../ClubContent";
import { useClub } from "../club-context";
import { EditorForm, type EditorProps } from "./EditorForm";
import type { ContentEditorField } from "./ContentFields";
import { savePartner } from "./partner-save";

const partnerFields: ContentEditorField[] = [
  {
    key: "partnershipType",
    ar: "نوع الشراكة بالعربية",
    en: "Partnership type in Arabic",
    type: "text",
  },
  {
    key: "partnershipType_en",
    ar: "نوع الشراكة بالإنجليزية",
    en: "Partnership type in English",
    type: "text",
  },
  { key: "websiteUrl", ar: "موقع الشريك", en: "Partner website", type: "url" },
];

export function PartnerEditor(props: EditorProps) {
  const ar = useClub().lang === "ar";
  const { item } = props;
  return (
    <EditorForm
      {...props}
      kind="partners"
      extraFields={partnerFields}
      clearMissing={["websiteUrl"]}
      onSave={savePartner}
      renderPreview={(base, draft, preview) => {
        const previewItem = {
          ...base,
          partnershipType: draft["partnershipType"] ?? item?.partnershipType ?? "",
          partnershipType_en: draft["partnershipType_en"] ?? item?.partnershipType_en ?? "",
          websiteUrl: draft["websiteUrl"] ?? item?.websiteUrl ?? "",
        };
        return (
          <div>
            <h4 className="mb-3 font-bold">{ar ? "بطاقة الشراكة" : "Partnership card"}</h4>
            <div className="max-w-xl">
              <ContentCard item={previewItem} kind="partners" preview imagePreview={preview} />
            </div>
          </div>
        );
      }}
    />
  );
}
