import { useId } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { weeklySeries, dateLabel, shiftDay } from "@/lib/club/dashboard";

type ChartProps = {
  ar: boolean;
  applicationAccess: boolean;
  today: string;
  counts: Record<string, number> | undefined;
  failed: boolean;
  retry: () => void;
  week: number;
  setWeek: (offset: number) => void;
};

export function WeeklyChart({
  ar,
  applicationAccess,
  today,
  counts,
  failed,
  retry,
  week,
  setWeek,
}: ChartProps) {
  const gradient = useId();
  const end = shiftDay(today, -7 * week);
  const start = shiftDay(end, -6);
  const { days, values, total, change } = weeklySeries(counts ?? {}, end);
  const peak = Math.max(...values);
  const step = Math.max(1, Math.ceil(peak / 3));
  const points = values.map((v, i) => ({ x: 7 + i * 14.4, y: 95 - (v / step) * 27 }));
  const path = points.reduce((curve, { x, y }, i) => {
    const last = points[i - 1];
    if (!last) return "M" + x + " " + y;
    const midpoint = (x + last.x) / 2;
    return curve + " C" + midpoint + " " + last.y + " " + midpoint + " " + y + " " + x + " " + y;
  }, "");
  const startLabel = dateLabel(
    start,
    ar,
    start.slice(0, 7) === end.slice(0, 7) ? { day: "numeric" } : undefined,
  );
  const title = applicationAccess
    ? ar
      ? "طلبات الانضمام"
      : "Applications"
    : ar
      ? "فعاليات النادي"
      : "Club events";
  const Trend = change !== null && change < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <section className="glass graph">
      <div className="heading">
        <h2>{title}</h2>
        <div className="period">
          <button
            type="button"
            disabled={week >= 51}
            onClick={() => setWeek(week + 1)}
            aria-label={ar ? "الأسبوع السابق" : "Previous week"}
          >
            <ChevronRight size={16} />
          </button>
          <span>
            {startLabel} –{" "}
            {dateLabel(
              end,
              ar,
              week > 8 ? { day: "numeric", month: "short", year: "numeric" } : undefined,
            )}
          </span>
          <button
            type="button"
            disabled={!week}
            onClick={() => setWeek(week - 1)}
            aria-label={ar ? "الأسبوع التالي" : "Next week"}
          >
            <ChevronLeft size={16} />
          </button>
        </div>
      </div>
      {failed ? (
        <div role="alert" className="empty">
          <p>{ar ? "تعذّر تحميل إحصاءات الأسبوع." : "Weekly activity could not be loaded."}</p>
          <button type="button" className="soft" onClick={retry}>
            {ar ? "إعادة المحاولة" : "Retry"}
          </button>
        </div>
      ) : !counts ? (
        <p className="empty" role="status">
          {ar ? "جارٍ تحميل الإحصاءات…" : "Loading activity…"}
        </p>
      ) : (
        <>
          <div className="volume" aria-live="polite">
            <strong>{total}</strong>
            {applicationAccess
              ? ar
                ? "طلبًا خلال الأسبوع"
                : "applications this week"
              : ar
                ? "فعالية خلال الأسبوع"
                : "events this week"}
            {change !== null && change !== 0 && (
              <span className={change > 0 ? "growth" : "growth decline"}>
                <Trend size={16} aria-hidden="true" />
                <bdi>
                  {change > 0 ? "+" : ""}
                  {change}%
                </bdi>
                {ar ? "عن الأسبوع السابق" : "vs. previous week"}
              </span>
            )}
          </div>
          <div
            className="plot"
            dir="ltr"
            role="img"
            aria-label={days.map((d, i) => dateLabel(d, ar) + ": " + values[i]).join(" · ")}
          >
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={gradient} x2="0%" y2="100%">
                  <stop stopColor="currentColor" stopOpacity=".25" />
                  <stop stopColor="currentColor" offset="100%" stopOpacity=".015" />
                </linearGradient>
              </defs>
              <path fill={"url(#" + gradient + ")"} d={path + " V95 H7 Z"} />
              <path
                fill="none"
                d={path}
                stroke="currentColor"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="axis" style={{ bottom: 5 + 27 * i + "%" }}>
                {i * step}
              </span>
            ))}
            {points.map(({ x, y }, i) => (
              <span key={days[i]}>
                <span
                  className={"daydot" + (peak && values.indexOf(peak) === i ? " high" : "")}
                  style={{ left: x + "%", top: y + "%" }}
                >
                  <b>{values[i]}</b>
                </span>
                <span className="xaxis" style={{ left: x + "%" }}>
                  {Number(days[i]?.slice(-2))}
                </span>
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
