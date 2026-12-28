import type { AdminSections } from "./admin-sections";

const dayFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Gaza",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function dayKey(value: string | Date) {
  if (typeof value === "string" && /^\d{4}-\d\d-\d\d(?: \d\d:\d\d)?$/.test(value))
    return value.slice(0, 10);
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dayFormatter.format(date) : "";
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(day + "T12:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function dateLabel(
  day: string,
  ar: boolean,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) {
  return new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(day + "T12:00Z"));
}

export function upcoming<T extends { date?: string; eventTime?: string }>(
  events: T[],
  today: string,
) {
  const end = shiftDay(today, 7);
  return events
    .filter((event) => event.date && event.date > today && event.date <= end)
    .sort((a, b) =>
      (a.date + " " + (a.eventTime || "")).localeCompare(b.date + " " + (b.eventTime || "")),
    );
}

export function weeklySeries(counts: Record<string, number>, end: string) {
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(end, index - 6));
  const values = days.map((day) => counts[day] ?? 0);
  const total = values.reduce((acc, n) => acc + n, 0);
  const previous = days.reduce((acc, day) => acc + (counts[shiftDay(day, -7)] ?? 0), 0);
  return {
    days,
    values,
    total,
    change: previous ? Math.round((100 * (total - previous)) / previous) : null,
  };
}

type Page = { applications: { submittedAt: string }[]; total: number };
export async function applicationSummary(
  end: string,
  read: (offset: number) => Promise<Page>,
  signal?: AbortSignal,
) {
  const start = shiftDay(end, -13);
  const counts: Record<string, number> = {};
  let offset = 0;
  while (true) {
    signal?.throwIfAborted();
    const { applications, total } = await read(offset);
    if (!applications.length && offset < total) throw new Error("Incomplete list of applications");
    for (const row of applications) {
      const day = dayKey(row.submittedAt);
      if (!day) throw new Error("Invalid application date");
      if (day < start) return { counts, total };
      if (day <= end) counts[day] = (counts[day] ?? 0) + 1;
    }
    offset += applications.length;
    if (offset >= total) return { counts, total };
  }
}

const pages = [
  "review",
  "agenda",
  "more",
  "add",
  "search",
  "calendar",
  "updates",
  "account",
] as const;
export type DashboardPage = AdminSections["tabs"][number][0] | (typeof pages)[number];
export function resolvePage(value: string, tabs: AdminSections["tabs"]): DashboardPage {
  const has = (key: string) => tabs.some(([id]) => id === key);
  if (value === "review" && !has("joinRequests")) return "dashboard";
  if ((value === "agenda" || value === "calendar") && !has("events")) return "dashboard";
  if (value === "updates" && !has("news") && !has("events")) return "dashboard";
  return (
    tabs.find(([key]) => key === value)?.[0] ?? pages.find((key) => key === value) ?? "dashboard"
  );
}
