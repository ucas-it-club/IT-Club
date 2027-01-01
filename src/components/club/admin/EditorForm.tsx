import { newsKey, refreshClub } from "@/lib/club/admin-queries";
import { MediaLibrary } from "../MediaLibrary";
import { ContentEditorImageUpload } from "../ContentEditorImageUpload";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useClub, clubPublicKey } from "../club-context";
import { googleDriveImageUrl } from "@/lib/club/google-drive";
import { BrandButton } from "@/components/club/BrandButton";
import { Input } from "@/components/ui/input";
import { Eye, EyeOff } from "lucide-react";
import { ContentFields, type ContentEditorField } from "./ContentFields";
import { TranslateButton } from "./TranslateButton";
import { saveContent } from "@/lib/club/supabase";
import type { loadPublic } from "@/lib/club/public-api";
import { contentSchema, type Content, type ContentCollection } from "@/lib/club/model";
import type { SaveInput } from "./editor-save";

export type EditorProps = {
  item: Content | null;
  onCancel: () => void;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

type FormProps = EditorProps & {
  kind: ContentCollection;
  extraFields: ContentEditorField[];
  article?: boolean;
  clearMissing?: readonly (keyof Omit<Content, "id">)[];
  children?: (markDirty: () => void) => ReactNode;
  footer?: (markDirty: () => void) => ReactNode;
  renderPreview?: (
    previewItem: Content,
    draft: Record<string, string>,
    preview: string,
  ) => ReactNode;
  onSave: (input: SaveInput) => Promise<string | undefined>;
};

export function EditorForm({
  kind,
  item,
  onCancel,
  onSaved,
  onDirtyChange,
  extraFields,
  article: isArticle = false,
  clearMissing = [],
  children,
  footer,
  renderPreview,
  onSave,
}: FormProps) {
  const { lang } = useClub();
  const ar = lang === "ar";
  const queryClient = useQueryClient();
  const [dirty, setDirty] = useState(false);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);

    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const [savedItemId, setSavedItemId] = useState(item?.id);
  const [images, setImages] = useState(item?.images || []);
  const [driveImageUrls, setDriveImageUrls] = useState(item?.driveImageUrls || []);
  const [driveImageLink, setDriveImageLink] = useState("");
  const [showFinalPreview, setShowFinalPreview] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const values = Object.fromEntries(
      Object.entries(item ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
    return values;
  });
  const [busy, setBusy] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translation, setTranslation] = useState({ revision: 0, description: "" });
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const [imagePending, setImagePending] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (busy || imagePending || translating) return;
    const values = Object.fromEntries(
      [...new FormData(e.currentTarget)].filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
    const parsed = contentSchema.safeParse(values);

    if (!parsed.success) {
      setError(
        ar ? "أدخل العنوان والوصف باللغتين." : "Enter the title and description in both languages.",
      );

      return;
    }

    const value: Omit<Content, "id"> = {
      title: values["title"]!.trim(),
      title_en: values["title_en"]!.trim(),
      description: values["description"]!.trim(),
      description_en: values["description_en"]!.trim(),
      images,
    };

    if (isArticle) value.driveImageUrls = driveImageUrls;
    const typedSlug = values["slug"]?.trim().toLowerCase() ?? item?.slug ?? "";

    if (typedSlug && (typedSlug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(typedSlug))) {
      setError(
        ar
          ? "اسم الرابط: حروف إنجليزية صغيرة وأرقام وشرطات فقط، مثل club-launch-2026."
          : "Link name: lowercase English letters, numbers and hyphens only, like club-launch-2026.",
      );

      return;
    }

    setBusy(true);
    setError("");

    let saved = false;
    try {
      const message = await onSave({
        ar,
        values,
        value,
        queryClient,
        persist: async (payload) => {
          const id = await saveContent(kind, payload, savedItemId, kind, typedSlug || null);
          saved = true;
          setSavedItemId(id);
          return id;
        },
      });
      if (message) {
        setError(message);
        return;
      }
      if (item?.id && kind !== "news") {
        queryClient.setQueryData<Awaited<ReturnType<typeof loadPublic>>>(clubPublicKey, (old) => {
          if (!old) return old;
          const updated = {
            ...item,
            ...value,
          };
          for (const key of clearMissing) if (value[key] === undefined) delete updated[key];
          const nextData = { ...old.data };
          nextData[kind] = [updated, ...old.data[kind].filter((c) => c.id !== item.id)];
          return { ...old, data: nextData };
        });
      }

      onSaved();
    } catch (error) {
      if (error instanceof Error && error.message.includes("content_slugs_pkey")) {
        setError(
          ar
            ? "اسم الرابط مستخدم لمحتوى آخر. اختر اسمًا مختلفًا أو اتركه فارغًا ليُنشأ تلقائيًا."
            : "That link name is already used. Pick another, or leave it empty to generate one.",
        );
        return;
      }
      setError(
        ar
          ? "تعذر حفظ المحتوى. تحقق من الصلاحيات والاتصال."
          : "Content could not be saved. Check permissions and connection.",
      );
    } finally {
      if (saved)
        void refreshClub(queryClient, kind === "news" ? [clubPublicKey, newsKey] : [clubPublicKey]);
      setBusy(false);
    }
  }

  function addDriveImage() {
    const url = googleDriveImageUrl(driveImageLink);

    if (!url) {
      setError(
        ar
          ? "ألصق رابط ملف صورة صحيحًا من Google Drive."
          : "Paste a valid Google Drive image file link.",
      );
      return;
    }
    if (driveImageUrls.length >= 20) {
      setError(ar ? "الحد الأقصى 20 صورة." : "You can add up to 20 images.");
      return;
    }

    setDriveImageUrls((current) => (current.includes(url) ? current : [...current, url]));
    setDriveImageLink("");
    setError("");
    setDirty(true);
  }

  function captureDraft(form: HTMLFormElement) {
    const entries = Object.fromEntries(new FormData(form)) as Record<string, FormDataEntryValue>;
    const values: Record<string, string> = {};
    for (const [key, value] of Object.entries(entries)) {
      if (typeof value === "string") values[key] = value;
    }
    setDraft((current) => ({ ...current, ...values }));
  }

  const previewItem: Content = {
    id: item?.id || "admin-preview",
    title: draft["title"] ?? item?.title ?? "",
    title_en: draft["title_en"] ?? item?.title_en ?? "",
    description: draft["description"] ?? item?.description ?? "",
    description_en: draft["description_en"] ?? item?.description_en ?? "",
    images: preview ? [preview, ...images] : images,
    driveImageUrls,
    date: draft["date"] ?? item?.date ?? "",
  };

  return (
    <form
      onSubmit={save}
      onChange={(event) => {
        setDirty(true);
        captureDraft(event.currentTarget);
      }}
      className="space-y-6 rounded-[2rem] border border-border bg-card p-6 shadow-card sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-black">
          {item ? (ar ? "تعديل المحتوى" : "Edit content") : ar ? "إضافة محتوى" : "Add content"}
        </h2>
        {renderPreview && (
          <BrandButton
            type="button"
            variant={showFinalPreview ? "primary" : "outline"}
            aria-expanded={showFinalPreview}
            onClick={() => setShowFinalPreview((shown) => !shown)}
          >
            {showFinalPreview ? <EyeOff size={16} /> : <Eye size={16} />}
            {showFinalPreview
              ? ar
                ? "إخفاء المعاينة"
                : "Hide preview"
              : ar
                ? "معاينة الشكل النهائي"
                : "Preview final appearance"}
          </BrandButton>
        )}
      </div>
      <TranslateButton
        key={kind + (item?.id ?? "new")}
        initial={item}
        ar={ar}
        kind={kind}
        disabled={busy}
        pending={translating}
        onPending={setTranslating}
        onTranslated={(patch) => {
          const description = patch["description_en"];
          if (description !== undefined) {
            setTranslation((previous) => ({ revision: previous.revision + 1, description }));
          }
          setDirty(true);
          setDraft((current) => ({ ...current, ...patch }));
        }}
      />
      <ContentFields
        translation={translation}
        ar={ar}
        item={item}
        extraFields={extraFields}
        onDirty={() => setDirty(true)}
        onDescriptionChange={(key, value) => setDraft((current) => ({ ...current, [key]: value }))}
      />

      {children?.(() => setDirty(true))}
      {isArticle && (
        <fieldset className="rounded-2xl border border-border p-5">
          <legend className="px-2 font-bold">
            {ar ? "صور Google Drive" : "Google Drive images"}
          </legend>
          <p className="mb-4 text-sm text-muted-foreground">
            {ar
              ? "اجعل صلاحية الملف «أي شخص لديه الرابط»، ثم ألصق رابط الصورة. أول صورة هي صورة الغلاف."
              : 'Set the file access to "Anyone with the link", then paste its image link. The first image is the cover.'}
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              type="url"
              dir="ltr"
              value={driveImageLink}
              placeholder="https://drive.google.com/file/d/.../view"
              aria-label={ar ? "رابط الصورة من Google Drive" : "Google Drive image link"}
              onChange={(event) => setDriveImageLink(event.target.value)}
            />
            <BrandButton type="button" variant="outline" onClick={addDriveImage}>
              {ar ? "إضافة الصورة" : "Add image"}
            </BrandButton>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {driveImageUrls.map((url, index) => (
              <div key={url}>
                <img
                  src={url}
                  alt={`${ar ? "صورة Drive" : "Drive image"} ${index + 1}`}
                  className="aspect-video w-full rounded-xl object-cover"
                />
                <BrandButton
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDriveImageUrls((current) => current.filter((image) => image !== url));
                    setDirty(true);
                  }}
                >
                  {ar ? "إزالة" : "Remove"}
                </BrandButton>
              </div>
            ))}
          </div>
          {images.length > 0 && (
            <div className="mt-6 border-t border-border pt-5">
              <p className="mb-3 text-sm font-bold">
                {ar ? "صور قديمة من التخزين الحالي" : "Legacy images from current storage"}
              </p>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {images.map((url) => (
                  <div key={url}>
                    <img
                      src={url}
                      alt={ar ? "صورة قديمة" : "Legacy image"}
                      className="aspect-video w-full rounded-xl object-cover"
                    />
                    <BrandButton
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setImages((current) => current.filter((image) => image !== url));
                        setDirty(true);
                      }}
                    >
                      {ar ? "إزالة" : "Remove"}
                    </BrandButton>
                  </div>
                ))}
              </div>
            </div>
          )}
        </fieldset>
      )}
      {!isArticle && (
        <details
          className="rounded-2xl border border-border p-5"
          onToggle={(e) => setMediaPickerOpen(e.currentTarget.open)}
        >
          <summary className="cursor-pointer font-bold">
            {ar ? "اختيار من مكتبة الصور" : "Choose from media library"}
          </summary>
          {mediaPickerOpen && (
            <MediaLibrary
              onSelect={(url) => {
                setImages((prev) => (prev.includes(url) ? prev : [...prev, url]));
                setDirty(true);
              }}
            />
          )}
        </details>
      )}
      {!isArticle && (
        <fieldset className="rounded-2xl border border-border p-5">
          <legend className="px-2 font-bold">{ar ? "الصور" : "Images"}</legend>
          <p className="mb-4 text-sm text-muted-foreground">
            {ar
              ? "اختاري الصور من المكتبة أو ارفعي صورة، ثم اضغطي حفظ ونشر لإظهارها في الموقع. أول صورة هي صورة الغلاف."
              : "Choose images from the library or upload one, then Save and publish. The first image is the cover."}
          </p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {images.map((url) => (
              <div key={url}>
                <img
                  src={url}
                  alt={ar ? "صورة المحتوى" : "Content image"}
                  className="h-28 w-full rounded-xl object-contain"
                />
                <BrandButton
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setImages((prev) => prev.filter((x) => x !== url));
                    setDirty(true);
                  }}
                >
                  {ar ? "إزالة" : "Remove"}
                </BrandButton>
              </div>
            ))}
          </div>
          <ContentEditorImageUpload
            ar={ar}
            disabled={busy}
            onUploaded={(url) => {
              setImages((current) => [...current, url]);
              setDirty(true);
            }}
            onPendingChange={setImagePending}
            onPreviewChange={setPreview}
          />
        </fieldset>
      )}
      {showFinalPreview && (
        <section className="space-y-5 rounded-[2rem] border border-primary/30 bg-brand-gradient-soft/20 p-4 sm:p-6">
          <div>
            <h3 className="text-xl font-black">
              {ar ? "معاينة الشكل النهائي" : "Final appearance preview"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {ar
                ? "المعاينة تتحدث تلقائيًا مع تعديل البيانات، قبل حفظ المحتوى."
                : "This preview updates as you edit, before the content is saved."}
            </p>
          </div>
          <div inert className="space-y-6">
            {renderPreview?.(previewItem, draft, preview)}
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}

      {footer?.(() => setDirty(true))}
      <div className="flex flex-wrap gap-3">
        <BrandButton type="submit" disabled={busy || imagePending || translating}>
          {busy ? (ar ? "جارٍ الحفظ…" : "Saving…") : ar ? "حفظ ونشر" : "Save and publish"}
        </BrandButton>
        <BrandButton type="button" variant="outline" disabled={busy} onClick={onCancel}>
          {ar ? "إلغاء" : "Cancel"}
        </BrandButton>
      </div>
    </form>
  );
}
