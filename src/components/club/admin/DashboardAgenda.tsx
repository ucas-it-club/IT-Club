import { DashboardLink } from "./DashboardLink";
import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { pick, type Content } from "@/lib/club/model";
import { dateLabel, shiftDay, upcoming } from "@/lib/club/dashboard";

export function DashboardAgenda({
  events,
  today,
  ar,
  calendar,
}: {
  events: Content[];
  today: string;
  ar: boolean;
  calendar: boolean;
}) {
  const [month, setMonth] = useState(today.slice(0, 7) + "-01");
  const [day, setDay] = useState("");
  const first = new Date(month + "T12:00Z");
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const marked = new Set(events.map((item) => item.date));
  const next = upcoming(events, today);
  const items = calendar
    ? events
        .filter((e) => e.date && (day ? e.date === day : e.date.startsWith(month.slice(0, 7))))
        .sort((a, b) =>
          (a.date + " " + (a.eventTime || "")).localeCompare(b.date + " " + (b.eventTime || "")),
        )
    : next;
  function move(diff: number) {
    setDay("");
    setMonth(shiftDay(month, diff === 1 ? count : -1).slice(0, 7) + "-01");
  }
  return (
    <div className="calendar-view">
      {calendar && (
        <section className="glass listing">
          <div className="heading">
            <h2>{dateLabel(month, ar, { month: "long", year: "numeric" })}</h2>
            <div className="period">
              <button
                type="button"
                onClick={() => move(-1)}
                aria-label={ar ? "الشهر السابق" : "Previous month"}
              >
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                onClick={() => move(1)}
                aria-label={ar ? "الشهر التالي" : "Next month"}
              >
                <ChevronLeft size={18} />
              </button>
            </div>
          </div>
          <div className="monthbox">
            {Array.from({ length: 7 }, (_, i) => (
              <small key={i}>
                {dateLabel(shiftDay(month, i - first.getUTCDay()), ar, { weekday: "short" })}
              </small>
            ))}
            {Array.from({ length: count }, (_, i) => {
              const date = shiftDay(month, i);
              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={day === date}
                  aria-current={date === today ? "date" : undefined}
                  style={i === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined}
                  onClick={() => setDay(day === date ? "" : date)}
                  aria-label={
                    dateLabel(date, ar) +
                    (marked.has(date) ? (ar ? "، توجد فعالية" : ", has an event") : "")
                  }
                >
                  {i + 1}
                  {marked.has(date) && <i />}
                </button>
              );
            })}
          </div>
        </section>
      )}
      <section className="glass listing">
        <div className="heading">
          <h2>
            {calendar
              ? day
                ? dateLabel(day, ar)
                : ar
                  ? "فعاليات الشهر"
                  : "This month"
              : ar
                ? "الأسبوع القادم"
                : "Next seven days"}
          </h2>
          <DashboardLink hash={calendar ? "agenda" : "calendar"} className="textlink">
            <CalendarDays size={18} />
            {calendar ? (ar ? "الجدول" : "Agenda") : ar ? "عرض التقويم" : "View calendar"}
          </DashboardLink>
        </div>
        <div aria-live="polite">
          {!items.length && (
            <p className="empty">
              {ar ? "لا توجد فعاليات في هذه الفترة." : "No events in this period."}
            </p>
          )}
          {items.map((e) => (
            <DashboardLink key={e.id} className="entry" hash={"events/" + e.id}>
              <span className="badge violet">
                <CalendarDays size={19} />
              </span>
              <span>
                <b>{pick(ar ? "ar" : "en", e.title, e.title_en)}</b>
                <small>
                  {dateLabel(e.date!, ar)} <bdi>{e.eventTime}</bdi>
                </small>
              </span>
              <ChevronLeft size={17} />
            </DashboardLink>
          ))}
        </div>
      </section>
    </div>
  );
}
