import { EventRegistrationAdmin } from "../EventRegistrationAdmin";
import { ContentCard } from "../ClubContent";
import { EventDetail } from "../EventDetail";
import { NewsDetail } from "../NewsDetail";
import { SheetsError, submissionError } from "@/lib/club/sheets";
import { MediaLibrary } from "../MediaLibrary";
import { ContentEditorImageUpload } from "../ContentEditorImageUpload";
import { checkPeople, EventPeopleEditor, initialPeopleRows } from "./EventPeopleEditor";
import { canManageMember } from "@/lib/club/admin-access";
import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useClub, clubPublicKey } from "../club-context";
import {
  saveContent,
  saveEventPeople,
  loadEventContributions,
  saveEventPartners,
  saveMemberPrivate,
  memberPrivateFromForm,
  memberPrivateKey,
  saveMemberSkills,
  memberSkillsKey,
  memberRecordsKey,
} from "@/lib/club/supabase";
import { fromColumns, loadPublic, toColumns } from "@/lib/club/public-api";
import { googleDriveImageUrl } from "@/lib/club/google-drive";
import {
  committees,
  contentSchema,
  defaultEventRegistration,
  eventPeople,
  membershipLength,
  publicPeople,
  safeUrl,
  type Content,
  type ContentCollection,
} from "@/lib/club/model";
import { contentEditorStrategy } from "./content-editor-strategies";
import { BrandButton } from "@/components/club/BrandButton";
import { MemberPrivateFields } from "./MemberPrivateFields";
import { MemberSkillsFields } from "./MemberSkills";
import { memberSkillsFromForm } from "@/lib/club/skills";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from "@/components/ui/select";
import { Eye, EyeOff } from "lucide-react";
import { ContentFields } from "./ContentFields";
import { MemberProfileFields } from "./MemberProfileFields";

const blank: Omit<Content, "id"> = { title: "", title_en: "", description: "", description_en: "" };

export function ContentEditor({
  manageEventSheets = true,
  memberRole = "",
  kind,
  item,
  onCancel,
  onSaved,
  onDirtyChange,
}: {
  manageEventSheets?: boolean;
  memberRole?: string;
  kind: ContentCollection;
  item: Content | null;
  onCancel: () => void;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { lang, data } = useClub();
  const ar = lang === "ar";
  const queryClient = useQueryClient();
  const [dirty, setDirty] = useState(false);
  const [peopleRows, setPeopleRows] = useState(() =>
    initialPeopleRows(
      item ? [...eventPeople(item, "presenter"), ...eventPeople(item, "organizer")] : [],
    ),
  );
  const peopleEventId = kind === "events" ? item?.id : undefined;
  const [peopleState, setPeopleState] = useState<"loading" | "ready" | "failed">(
    peopleEventId ? "loading" : "ready",
  );
  useEffect(() => {
    if (!peopleEventId) return;
    let active = true;
    loadEventContributions(peopleEventId).then(
      (people) => {
        if (!active) return;
        setPeopleRows(initialPeopleRows(people));
        setPeopleState("ready");
      },
      () => active && setPeopleState("failed"),
    );
    return () => {
      active = false;
    };
  }, [peopleEventId]);
  const [partnerIds, setPartnerIds] = useState(item?.partnerIds ?? []);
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
  const editorStrategy = contentEditorStrategy(kind);
  const isArticle = editorStrategy.article === true;
  const [articleKind, setArticleKind] = useState<"events" | "news">(
    editorStrategy.initialArticleKind ?? "events",
  );
  const targetKind: ContentCollection = isArticle ? articleKind : kind;
  const targetStrategy = contentEditorStrategy(targetKind);
  const [showFinalPreview, setShowFinalPreview] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const values = Object.fromEntries(
      Object.entries(item ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
    if (item?.durationMinutes) values["durationHours"] = String(item.durationMinutes / 60);
    return values;
  });

  const allowedCommittees = committees.filter(([key]) =>
    canManageMember(memberRole, { committee: key }),
  );
  const [committee, setCommittee] = useState(
    item?.isFounder || item?.committee === "administrative"
      ? "administrative"
      : item?.committee && committees.some(([key]) => key === item.committee)
        ? item.committee
        : allowedCommittees[0]?.[0] || "media",
  );

  const [gender, setGender] = useState(item?.gender === "female" ? "female" : "male");
  const [status, setStatus] = useState(item?.status || "upcoming");
  const [publicationStatus, setPublicationStatus] = useState<"draft" | "published">(
    item?.publicationStatus || "draft",
  );
  const [eventRegistration, setEventRegistration] = useState(
    item?.eventRegistration || defaultEventRegistration,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const [imagePending, setImagePending] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (busy || imagePending) return;
    const checkedPeople = checkPeople(peopleRows, ar);
    const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const parsed = contentSchema.safeParse(values);

    if (!parsed.success) {
      setError(
        ar ? "أدخل العنوان والوصف باللغتين." : "Enter the title and description in both languages.",
      );

      return;
    }

    const value: Omit<Content, "id"> = {
      ...blank,
      title: values["title"]!.trim(),
      title_en: values["title_en"]!.trim(),
      description: values["description"]!.trim(),
      description_en: values["description_en"]!.trim(),
      images,
    };

    if (
      editorStrategy.member &&
      !canManageMember(memberRole, { committee, isFounder: committee === "administrative" })
    ) {
      setError(ar ? "ليس لديك صلاحية لإدارة هذه اللجنة." : "You cannot manage this committee.");
      return;
    }

    const specific = targetStrategy.buildData({
      ar,
      values,
      committee,
      gender: gender === "female" ? "female" : "male",
      status,
      eventRegistration,
    });
    if ("error" in specific) {
      setError(specific.error);
      return;
    }
    Object.assign(value, specific.data);
    if (targetKind === "events" && peopleState !== "ready") {
      setError(
        ar
          ? "لم تُحمّل مساهمات الفعالية بعد. أعد تحميل الصفحة وحاول مجددًا."
          : "The event's contributions have not loaded. Reload the page and try again.",
      );
      return;
    }
    if (targetKind === "events" && typeof checkedPeople === "string") {
      setError(checkedPeople);
      return;
    }
    if (editorStrategy.article) value.driveImageUrls = driveImageUrls;
    if (targetKind === "news") value.publicationStatus = publicationStatus;

    for (const key of ["websiteUrl", "githubUrl", "linkedinUrl", "behanceUrl"] as const) {
      const url = values[key]?.trim();

      if (url) {
        if (!safeUrl(url)) {
          setError(ar ? "استخدم روابط HTTPS صحيحة." : "Use valid HTTPS links.");

          return;
        }

        value[key] = url;
      }
    }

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

    try {
      const savedId = await saveContent(targetKind, value, savedItemId, kind, typedSlug || null);
      setSavedItemId(savedId);
      if (targetKind === "events" && typeof checkedPeople !== "string") {
        await saveEventPeople(savedId, checkedPeople);
        await saveEventPartners(savedId, partnerIds);
      }
      if (editorStrategy.member) {
        const row = toColumns("memberRecord", value) as Parameters<typeof fromColumns>[1];
        const record = fromColumns("memberRecord", row);
        queryClient.setQueryData<Record<string, Partial<Content>>>(memberRecordsKey, (old) => ({
          ...old,
          [savedId]: record as Partial<Content>,
        }));
        void queryClient.invalidateQueries({ queryKey: memberRecordsKey });
      }
      const privateDetails = editorStrategy.member ? memberPrivateFromForm(values) : null;
      if (privateDetails) {
        await saveMemberPrivate(savedId, privateDetails);
        queryClient.setQueryData(memberPrivateKey(savedId), privateDetails);
      }
      const skills = editorStrategy.member ? memberSkillsFromForm(values) : null;
      if (skills) {
        await saveMemberSkills(savedId, skills);
        void queryClient.invalidateQueries({ queryKey: memberSkillsKey });
      }

      if (manageEventSheets) await targetStrategy.afterSave?.(savedId, value);

      if (item?.id && targetKind !== "news") {
        queryClient.setQueryData<Awaited<ReturnType<typeof loadPublic>>>(clubPublicKey, (old) => {
          if (!old) return old;
          const updated = {
            ...item,
            ...value,
            ...(targetKind === "events" && typeof checkedPeople !== "string"
              ? { people: publicPeople(checkedPeople), partnerIds }
              : {}),
          };
          for (const key of [
            "displayOrder",
            "attendeeCount",
            "campusBranch",
            "graduationYear",
            "certificateName_en",
            "major",
            "joinedOn",
            "behanceUrl",
          ] as const)
            if (value[key] === undefined) delete updated[key];
          targetStrategy.sanitizeUpdated?.(updated);
          const nextData = { ...old.data };
          nextData[kind] = old.data[kind].filter((c) => c.id !== item.id);
          nextData[targetKind] = [updated, ...nextData[targetKind].filter((c) => c.id !== item.id)];
          return { ...old, data: nextData };
        });
      }
      void queryClient.invalidateQueries({ queryKey: clubPublicKey });

      onSaved();
    } catch (error) {
      if (error instanceof SheetsError) {
        setError(
          (ar
            ? "تم حفظ الفعالية، لكن لم يتأكد إنشاء تبويب التسجيلات. "
            : "The event was saved, but registration tab creation was not confirmed. ") +
            submissionError(error, ar),
        );
        return;
      }
      if (error instanceof Error && error.message.includes("content_slugs_pkey")) {
        setError(
          ar
            ? "اسم الرابط مستخدم لمحتوى آخر. اختر اسمًا مختلفًا أو اتركه فارغًا ليُنشأ تلقائيًا."
            : "That link name is already used. Pick another, or leave it empty to generate one.",
        );
        return;
      }
      const specificError = editorStrategy.getSaveError?.(error, ar);
      setError(
        specificError ??
          (ar
            ? "تعذر حفظ المحتوى. تحقق من الصلاحيات والاتصال."
            : "Content could not be saved. Check permissions and connection."),
      );
    } finally {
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

  const extraFields = targetStrategy.fields(ar);

  const previewPeople = peopleRows
    .filter((row) => !row.searching)
    .map(({ key: _key, searching: _searching, ...person }) => person);
  const previewItem: Content = {
    id: item?.id || "admin-preview",
    title: draft["title"] ?? item?.title ?? "",
    title_en: draft["title_en"] ?? item?.title_en ?? "",
    description: draft["description"] ?? item?.description ?? "",
    description_en: draft["description_en"] ?? item?.description_en ?? "",
    images: preview ? [preview, ...images] : images,
    driveImageUrls,
    date: draft["date"] ?? item?.date ?? "",
    status,
    eventTime: draft["eventTime"] ?? item?.eventTime ?? "",
    ...(draft["durationHours"]
      ? { durationMinutes: Number(draft["durationHours"]) * 60 }
      : item?.durationMinutes
        ? { durationMinutes: item.durationMinutes }
        : {}),
    eventType: draft["eventType"] ?? item?.eventType ?? "",
    eventType_en: draft["eventType_en"] ?? item?.eventType_en ?? "",
    people: previewPeople,
    partnershipType: draft["partnershipType"] ?? item?.partnershipType ?? "",
    partnershipType_en: draft["partnershipType_en"] ?? item?.partnershipType_en ?? "",
    websiteUrl: draft["websiteUrl"] ?? item?.websiteUrl ?? "",
    eventRegistration,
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
        {(editorStrategy.partner || isArticle) && (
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
      <ContentFields
        ar={ar}
        item={item}
        extraFields={extraFields}
        onDirty={() => setDirty(true)}
        onDescriptionChange={(key, value) => setDraft((current) => ({ ...current, [key]: value }))}
      />
      {editorStrategy.member && (
        <MemberProfileFields ar={ar} item={item} onDirty={() => setDirty(true)} />
      )}
      {isArticle && (
        <div className="grid gap-5 sm:grid-cols-2">
          {(
            [
              ["summary", "ملخص قصير بالعربية (اختياري)", "Short summary in Arabic (optional)"],
              [
                "summary_en",
                "ملخص قصير بالإنجليزية (اختياري)",
                "Short summary in English (optional)",
              ],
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
      )}
      {editorStrategy.member && (
        <>
          {committee === "administrative" && (
            <label className="block">
              <span className="mb-2 block">
                {ar ? "ترتيب العرض في الهيئة الإدارية" : "Administrative board display order"}
              </span>
              <Input
                name="boardOrder"
                type="number"
                min={1}
                max={9999}
                step={1}
                defaultValue={item?.displayOrder ?? ""}
                placeholder="1"
              />
              <p className="mt-2 text-xs text-muted-foreground">
                {ar
                  ? "الرقم الأصغر أولًا: 1 ثم 2 ثم 3. اتركه فارغًا ليظهر بعد الأعضاء المرتّبين."
                  : "Lower numbers appear first: 1, 2, 3. Leave blank to appear after ranked members."}
              </p>
            </label>
          )}
          <label className="block">
            <span className="mb-2 block">{ar ? "تصنيف العضو" : "Member group"}</span>
            <Select dir={ar ? "rtl" : "ltr"} value={gender} onValueChange={setGender}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir={ar ? "rtl" : "ltr"}>
                <SelectGroup>
                  <SelectItem value="male">{ar ? "الطلاب" : "Male students"}</SelectItem>
                  <SelectItem value="female">{ar ? "الطالبات" : "Female students"}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <p className="mt-2 text-xs text-muted-foreground">
              {ar
                ? "الأعضاء الحاليون ضمن الطلاب افتراضيًا. الهيئة الإدارية تُعرض دون تقسيم."
                : "Existing members default to male students. The administrative board remains ungrouped."}
            </p>
          </label>
          <label className="block">
            <span className="mb-2 block">{ar ? "اللجنة" : "Committee"}</span>
            <Select
              dir={ar ? "rtl" : "ltr"}
              value={committee}
              onValueChange={(v) => {
                setCommittee(v);
                setDirty(true);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir={ar ? "rtl" : "ltr"}>
                <SelectGroup>
                  {(memberRole === "editor" || memberRole === "super_admin") && (
                    <SelectItem value="administrative">
                      {ar ? "الهيئة الإدارية" : "Administrative board"}
                    </SelectItem>
                  )}
                  {allowedCommittees.map(([key, a, en]) => (
                    <SelectItem key={key} value={key}>
                      {ar ? a : en}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </label>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block">{ar ? "حالة العضوية" : "Membership status"}</span>
              <Select
                dir={ar ? "rtl" : "ltr"}
                name="memberStatus"
                defaultValue={item?.memberStatus || "active"}
                onValueChange={() => setDirty(true)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir={ar ? "rtl" : "ltr"}>
                  <SelectGroup>
                    {(
                      [
                        ["active", "نشط", "Active"],
                        ["inactive", "غير نشط", "Inactive"],
                        ["alumni", "خريج", "Alumni"],
                        ["withdrawn", "منسحب", "Withdrawn"],
                      ] as const
                    ).map(([key, a, en]) => (
                      <SelectItem key={key} value={key}>
                        {ar ? a : en}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>
            <label className="block">
              <span className="mb-2 block">{ar ? "فرع الكلية" : "Campus branch"}</span>
              <Select
                dir={ar ? "rtl" : "ltr"}
                name="campusBranch"
                defaultValue={item?.campusBranch ?? "unset"}
                onValueChange={() => setDirty(true)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir={ar ? "rtl" : "ltr"}>
                  <SelectGroup>
                    <SelectItem value="unset">{ar ? "غير محدد" : "Not set"}</SelectItem>
                    <SelectItem value="male">{ar ? "فرع الطلاب" : "Male branch"}</SelectItem>
                    <SelectItem value="female">{ar ? "فرع الطالبات" : "Female branch"}</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>
            <label className="block">
              <span className="mb-2 block">
                {ar ? "سنة التخرج المتوقعة" : "Expected graduation year"}
              </span>
              <Input
                name="graduationYear"
                type="number"
                min={2000}
                max={2100}
                step={1}
                defaultValue={item?.graduationYear ?? ""}
              />
            </label>
            <label className="block">
              <span className="mb-2 block">{ar ? "تاريخ الانضمام" : "Join date"}</span>
              <Input name="joinedOn" type="date" defaultValue={item?.joinedOn ?? ""} />
              <MembershipLength
                ar={ar}
                length={membershipLength(item?.joinedOn, new Date().toLocaleDateString("en-CA"))}
              />
            </label>
          </div>
          <MemberSkillsFields ar={ar} memberId={item?.id ?? ""} />
          {memberRole === "super_admin" && (
            <MemberPrivateFields ar={ar} memberId={item?.id ?? ""} />
          )}
        </>
      )}
      {targetStrategy.event && (
        <>
          <fieldset className="space-y-5 rounded-2xl border border-border p-5">
            <legend className="px-2 font-bold">{ar ? "معلومات الفعالية" : "Event details"}</legend>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-bold">
                <span className="mb-2 block">{ar ? "وقت الفعالية" : "Event time"}</span>
                <Input name="eventTime" type="time" required defaultValue={item?.eventTime || ""} />
              </label>
              <label className="block text-sm font-bold">
                <span className="mb-2 block">
                  {ar ? "مدة الفعالية بالساعات" : "Duration in hours"}
                </span>
                <Input
                  name="durationHours"
                  type="number"
                  required
                  min={0.25}
                  max={24}
                  step={0.25}
                  defaultValue={item?.durationMinutes ? item.durationMinutes / 60 : ""}
                />
              </label>
              {(
                [
                  ["eventType", "نوع الفعالية بالعربية", "Event type in Arabic", 100],
                  ["eventType_en", "نوع الفعالية بالإنجليزية", "Event type in English", 100],
                ] as const
              ).map(([key, a, en, maxLength]) => (
                <label key={key} className="block text-sm font-bold">
                  <span className="mb-2 block">{ar ? a : en}</span>
                  <Input
                    name={key}
                    required
                    minLength={2}
                    maxLength={maxLength}
                    defaultValue={item?.[key] || ""}
                    dir={key.endsWith("_en") ? "ltr" : "rtl"}
                  />
                </label>
              ))}
              <label className="block text-sm font-bold">
                <span className="mb-2 block">{ar ? "عدد الحضور" : "Attendee count"}</span>
                <Input
                  name="attendeeCount"
                  type="number"
                  min={0}
                  max={9999999}
                  step={1}
                  defaultValue={item?.attendeeCount ?? ""}
                />
              </label>
              <label className="block text-sm font-bold">
                <span className="mb-2 block">{ar ? "الفرع" : "Campus branch"}</span>
                <Select
                  name="campusBranch"
                  dir={ar ? "rtl" : "ltr"}
                  defaultValue={item?.campusBranch ?? "unset"}
                  onValueChange={() => setDirty(true)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent dir={ar ? "rtl" : "ltr"}>
                    <SelectGroup>
                      <SelectItem value="unset">{ar ? "غير محدد" : "Not set"}</SelectItem>
                      <SelectItem value="male">{ar ? "فرع الطلاب" : "Male branch"}</SelectItem>
                      <SelectItem value="female">
                        {ar ? "فرع الطالبات" : "Female branch"}
                      </SelectItem>
                      <SelectItem value="both">{ar ? "الفرعان" : "Both branches"}</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </label>
            </div>
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-bold">{ar ? "الشركاء" : "Partners"}</legend>
              {data.partners.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {ar ? "لا يوجد شركاء بعد." : "No partners yet."}
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.partners.map((partner) => (
                    <label
                      key={partner.id}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={partnerIds.includes(partner.id)}
                        onChange={(e) =>
                          setPartnerIds((ids) =>
                            e.target.checked
                              ? [...ids, partner.id]
                              : ids.filter((id) => id !== partner.id),
                          )
                        }
                        className="size-4 accent-primary"
                      />
                      <span>{ar ? partner.title : partner.title_en}</span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          </fieldset>
          <fieldset className="min-w-0 space-y-5 rounded-2xl border border-border p-5">
            <legend className="px-2 font-bold">
              {ar ? "المساهمون في الفعالية" : "Event contributions"}
            </legend>
            {peopleState === "ready" ? (
              <EventPeopleEditor
                rows={peopleRows}
                onChange={(rows) => {
                  setPeopleRows(rows);
                  setDirty(true);
                }}
                members={data.members}
                ar={ar}
              />
            ) : (
              <p role="status" className="text-sm text-muted-foreground">
                {peopleState === "loading"
                  ? ar
                    ? "جارٍ تحميل المساهمات…"
                    : "Loading contributions…"
                  : ar
                    ? "تعذر تحميل المساهمات. أعد تحميل الصفحة."
                    : "Could not load contributions. Reload the page."}
              </p>
            )}
          </fieldset>
          <label className="block">
            <span className="mb-2 block">{ar ? "الحالة" : "Status"}</span>
            <Select
              dir={ar ? "rtl" : "ltr"}
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setDraft((current) => ({ ...current, status: v }));
                setDirty(true);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir={ar ? "rtl" : "ltr"}>
                <SelectGroup>
                  <SelectItem value="upcoming">{ar ? "قادمة" : "Upcoming"}</SelectItem>
                  <SelectItem value="past">{ar ? "سابقة" : "Past"}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </label>
          <EventRegistrationAdmin
            manageSheets={manageEventSheets}
            eventId={item?.id}
            value={eventRegistration}
            onChange={(next) => {
              setEventRegistration(next);
              setDirty(true);
            }}
          />
        </>
      )}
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
            {editorStrategy.partner && (
              <div>
                <h4 className="mb-3 font-bold">{ar ? "بطاقة الشراكة" : "Partnership card"}</h4>
                <div className="max-w-xl">
                  <ContentCard item={previewItem} kind="partners" preview imagePreview={preview} />
                </div>
              </div>
            )}
            {isArticle && (
              <>
                <div>
                  <h4 className="mb-3 font-bold">{ar ? "بطاقة العرض" : "Listing card"}</h4>
                  <div className="max-w-xl">
                    <ContentCard
                      item={previewItem}
                      kind={articleKind}
                      preview
                      imagePreview={preview}
                    />
                  </div>
                </div>
                <div>
                  <h4 className="mb-3 font-bold">{ar ? "صفحة التفاصيل" : "Details page"}</h4>
                  {targetStrategy.event ? (
                    <EventDetail event={previewItem} lang={lang} previewImage={preview} />
                  ) : (
                    <NewsDetail news={previewItem} lang={lang} previewImage={preview} />
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {kind === "news" && (
        <label className="block">
          <span className="mb-2 block">{ar ? "حالة النشر" : "Publication status"}</span>
          <Select
            value={publicationStatus}
            onValueChange={(value) => {
              if (value === "draft" || value === "published") {
                setPublicationStatus(value);
                setDirty(true);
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
      )}
      <div className="flex flex-wrap gap-3">
        <BrandButton type="submit" disabled={busy || imagePending}>
          {busy ? (ar ? "جارٍ الحفظ…" : "Saving…") : ar ? "حفظ ونشر" : "Save and publish"}
        </BrandButton>
        <BrandButton type="button" variant="outline" disabled={busy} onClick={onCancel}>
          {ar ? "إلغاء" : "Cancel"}
        </BrandButton>
      </div>
    </form>
  );
}

function MembershipLength({
  ar,
  length,
}: {
  ar: boolean;
  length: ReturnType<typeof membershipLength>;
}) {
  if (!length) return null;
  return (
    <span className="mt-2 block text-sm text-muted-foreground">
      {ar
        ? `مدة العضوية: ${length.years} سنة و${length.months} شهر`
        : `Member for ${length.years} years, ${length.months} months`}
    </span>
  );
}
