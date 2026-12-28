import { EventRegistrationAdmin } from "../EventRegistrationAdmin";
import { EventDetail } from "../EventDetail";
import { EventPeopleEditor, initialPeopleRows } from "./EventPeopleEditor";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from "@/components/ui/select";
import { useState, useEffect } from "react";
import { useClub } from "../club-context";
import { defaultEventRegistration, eventPeople } from "@/lib/club/model";
import { loadEventContributions } from "@/lib/club/supabase";
import { EditorForm, type EditorProps } from "./EditorForm";
import { ArticleFields, ArticlePreview } from "./ArticleFields";
import { saveEvent } from "./event-save";

export function EventEditor({
  manageEventSheets,
  ...props
}: EditorProps & { manageEventSheets: boolean }) {
  const { item } = props;
  const { lang, data } = useClub();
  const ar = lang === "ar";
  const [peopleRows, setPeopleRows] = useState(() =>
    initialPeopleRows(
      item ? [...eventPeople(item, "presenter"), ...eventPeople(item, "organizer")] : [],
    ),
  );
  const peopleEventId = item?.id;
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
  const [status, setStatus] = useState(item?.status || "upcoming");
  const [eventRegistration, setEventRegistration] = useState(
    item?.eventRegistration || defaultEventRegistration,
  );
  const previewPeople = peopleRows
    .filter((row) => !row.searching)
    .map(({ key: _key, searching: _searching, ...person }) => person);

  return (
    <EditorForm
      {...props}
      kind="events"
      article
      extraFields={[{ key: "date", ar: "موعد الفعالية", en: "Event date", type: "date" }]}
      clearMissing={["attendeeCount", "campusBranch"]}
      onSave={(input) =>
        saveEvent(input, {
          status,
          eventRegistration,
          manageEventSheets,
          partnerIds,
          peopleRows,
          peopleState,
        })
      }
      renderPreview={(base, draft, preview) => {
        const previewItem = {
          ...base,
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
          eventRegistration,
        };

        return (
          <ArticlePreview articleKind="events" previewItem={previewItem} preview={preview}>
            <EventDetail event={previewItem} lang={lang} previewImage={preview} />
          </ArticlePreview>
        );
      }}
    >
      {(markDirty) => (
        <>
          <ArticleFields item={item} />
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
                  onValueChange={() => markDirty()}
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
                  markDirty();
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
                markDirty();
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
              markDirty();
            }}
          />
        </>
      )}
    </EditorForm>
  );
}
