import { useEffect, useState } from "react";

export function GazaTime({ seconds = true }: { seconds?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);

    return () => window.clearInterval(timer);
  }, []);

  if (!now) return seconds ? "--:--:--" : "--:--";

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Gaza",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: seconds ? "2-digit" : undefined,
  }).format(now);
}
