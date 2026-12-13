import { useEffect, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { dateParts, eventDisplayStatus } from "@/lib/club/event-timing";
import { collegeUrl, local } from "@/lib/club/model";
import { pageOf } from "@/lib/club/paths";
import ucasIcon from "@/assets/ucas-college-icon.webp";
import { useClub } from "./club-context";

export function SiteStatus() {
  return pageOf(useLocation().pathname) === "" ? <StatusChips /> : null;
}

function StatusChips() {
  const { lang, data, visitorCount } = useClub();
  const ar = lang === "ar";
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const onScroll = () => html.toggleAttribute("data-status-away", window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      html.removeAttribute("data-status-away");
    };
  }, []);

  const time = now
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Gaza",
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(now)
    : "--:--:--";
  const next = data.events
    .filter((item) => eventDisplayStatus(item, new Date()) === "upcoming")
    .sort((a, b) => (a.date || "").localeCompare(b.date || ""))[0];
  const nextDate = dateParts(next?.date, lang);

  const cells: [string, React.ReactNode][] = [
    [ar ? "الوقت في غزة" : "Time in Gaza", <span className="club-status-num">{time}</span>],
  ];
  if (visitorCount !== null)
    cells.push([
      ar ? "زوار الموقع" : "Site visitors",
      <span className="club-status-num">{visitorCount.toLocaleString("en-US")}</span>,
    ]);
  if (next)
    cells.push([
      ar ? "الفعالية القادمة" : "Next event",
      `${local(next, "title", lang)}${nextDate ? ` · ${nextDate.day} ${nextDate.month}` : ""}`,
    ]);

  return (
    <dl className="club-status" dir={ar ? "rtl" : "ltr"}>
      <div className="club-status-college">
        <dt>{ar ? "الكلية" : "College"}</dt>
        <dd>
          <a
            href={collegeUrl[lang]}
            target="_blank"
            rel="noopener"
            title={
              ar ? "الكلية الجامعية للعلوم التطبيقية" : "University College of Applied Sciences"
            }
          >
            <img src={ucasIcon} alt="" width={36} height={96} decoding="async" />
            UCAS
          </a>
        </dd>
      </div>
      {cells.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
