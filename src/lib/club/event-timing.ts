import type { Content, Lang } from "./model";

const eventTimeZone = "Asia/Hebron";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function localParts(now: Date) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: eventTimeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );

  return {
    date: `${values["year"]}-${values["month"]}-${values["day"]}`,
    minutes: Number(values["hour"]) * 60 + Number(values["minute"]),
  };
}

export function formatEventTime(time: string | undefined, lang: Lang) {
  if (!time || !timePattern.test(time)) return "";
  const [hour = 0, minute = 0] = time.split(":").map(Number);

  return new Intl.DateTimeFormat(lang === "ar" ? "ar-PS-u-nu-latn" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2000, 0, 1, hour, minute)));
}

export function formatEventDuration(durationMinutes: number | undefined, lang: Lang) {
  if (!Number.isInteger(durationMinutes) || (durationMinutes ?? 0) < 1) return "";

  const hours = durationMinutes! / 60;
  const value = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(hours);

  if (lang === "ar") return `${value} ساعة`;
  return `${value} ${hours === 1 ? "hour" : "hours"}`;
}

export function eventHasEnded(event: Content, now = new Date()) {
  if (event.status === "past") return true;
  if (!event.date || !datePattern.test(event.date)) return false;

  const local = localParts(now);
  const eventTime = event.eventTime;
  const durationMinutes = event.durationMinutes;
  const hasDetailedTime =
    Boolean(eventTime && timePattern.test(eventTime)) &&
    Number.isInteger(durationMinutes) &&
    (durationMinutes ?? 0) >= 1;
  if (!hasDetailedTime) return event.date < local.date;

  const [hour = 0, minute = 0] = eventTime!.split(":").map(Number);
  const eventDay = Date.parse(`${event.date}T00:00:00Z`) / 86400000;
  const localDay = Date.parse(`${local.date}T00:00:00Z`) / 86400000;
  const elapsed = (localDay - eventDay) * 1440 + local.minutes - hour * 60 - minute;
  return elapsed >= durationMinutes!;
}

export function eventDisplayStatus(event: Content, now = new Date()) {
  if (event.status !== "upcoming" && event.status !== "past") return undefined;
  return eventHasEnded(event, now) ? "past" : event.status;
}

export const byDate = (a: Content, b: Content) => (a.date || "").localeCompare(b.date || "");

export function nextEvent(events: Content[], now = new Date()) {
  return events.filter((event) => eventDisplayStatus(event, now) === "upcoming").sort(byDate)[0];
}

export function eventRegistrationIsAvailable(event: Content, now = new Date()) {
  return (
    event.status === "upcoming" &&
    event.eventRegistration?.enabled === true &&
    !eventHasEnded(event, now)
  );
}

const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export function dateParts(date: string | undefined, lang: "ar" | "en") {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const month =
    lang === "ar"
      ? ARABIC_MONTHS[m - 1]!
      : new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(
          new Date(Date.UTC(y, m - 1, d)),
        );
  return { day: String(d), month, year: String(y) };
}

export function formatDate(date: string | undefined, lang: Lang) {
  const parts = dateParts(date, lang);
  if (!parts) return date ?? "";
  const { day, month, year } = parts;
  return lang === "ar" ? `${day} ${month} ${year}` : `${month} ${day}, ${year}`;
}
