import {
  campusBranches,
  eventDetailsSchema,
  publicPeople,
  type EventRegistration,
} from "@/lib/club/model";
import { ensureEventSheet, SheetsError, submissionError } from "@/lib/club/sheets";
import { saveEventPeople, saveEventPartners } from "@/lib/club/supabase";
import { checkPeople, type PersonRow } from "./EventPeopleEditor";
import { articleData, type SaveInput } from "./editor-save";

type EventDetails = { status: string; eventRegistration: EventRegistration };

type EventOptions = EventDetails & {
  peopleState: "loading" | "ready" | "failed";
  peopleRows: PersonRow[];
  partnerIds: string[];
  manageEventSheets: boolean;
};

export function eventData(context: Pick<SaveInput, "values" | "ar"> & EventDetails) {
  const eventDetails = eventDetailsSchema.safeParse({
    eventTime: context.values["eventTime"],
    durationMinutes: Number(context.values["durationHours"]) * 60,
    eventType: context.values["eventType"],
    eventType_en: context.values["eventType_en"],
  });
  if (!eventDetails.success) {
    return {
      error: context.ar
        ? "أكمل معلومات الفعالية. يجب أن تكون المدة بين ربع ساعة و24 ساعة."
        : "Complete the event details. Duration must be between 0.25 and 24 hours.",
    };
  }
  const attendees = context.values["attendeeCount"]?.trim();
  const branch = campusBranches.find((b) => b === context.values["campusBranch"]);
  if (attendees && !/^\d{1,7}$/.test(attendees)) {
    return {
      error: context.ar
        ? "عدد الحضور يجب أن يكون رقمًا صحيحًا من 0 فأكثر."
        : "Attendee count must be a whole number, 0 or more.",
    };
  }
  return {
    data: {
      ...articleData(context),
      ...eventDetails.data,
      ...(attendees ? { attendeeCount: Number(attendees) } : {}),
      ...(branch ? { campusBranch: branch } : {}),
      status: context.status,
      eventRegistration: context.eventRegistration,
    },
  };
}

export async function saveEvent(
  input: SaveInput,
  options: EventOptions,
  api = { saveEventPeople, saveEventPartners, ensureEventSheet },
) {
  const { ar, value, values, persist } = input;
  const { status, eventRegistration, peopleState, peopleRows, partnerIds, manageEventSheets } =
    options;
  const details = eventData({ ar, values, status, eventRegistration });
  if ("error" in details) return details.error;
  if (peopleState !== "ready")
    return ar
      ? "لم تُحمّل مساهمات الفعالية بعد. أعد تحميل الصفحة وحاول مجددًا."
      : "The event's contributions have not loaded. Reload the page and try again.";
  const people = checkPeople(peopleRows, ar);
  if (typeof people === "string") return people;
  Object.assign(value, details.data);
  const id = await persist(value);
  await api.saveEventPeople(id, people);
  await api.saveEventPartners(id, partnerIds);
  if (manageEventSheets && status === "upcoming" && eventRegistration.enabled) {
    try {
      await api.ensureEventSheet(id, value.title || value.title_en);
    } catch (error) {
      if (!(error instanceof SheetsError)) throw error;
      return (
        (ar
          ? "تم حفظ الفعالية، لكن لم يتأكد إنشاء تبويب التسجيلات. "
          : "The event was saved, but registration tab creation was not confirmed. ") +
        submissionError(error, ar)
      );
    }
  }
  value.people = publicPeople(people);
  value.partnerIds = partnerIds;
  return undefined;
}
