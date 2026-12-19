import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { hrefOf } from "@/lib/club/paths";
import { readConsent, setConsent, startAnalytics, type Consent } from "@/lib/club/analytics";

export function PrivacyNotice({ ar }: { ar: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (readConsent()) startAnalytics();
    else setShow(true);
  }, []);

  if (!show) return null;

  const choose = (choice: Consent) => {
    setShow(false);
    setConsent(choice);
  };

  return (
    <div
      role="region"
      aria-label={ar ? "إشعار الخصوصية" : "Privacy notice"}
      className="club-notice fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-md shadow-card"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-xs sm:flex-nowrap sm:gap-5 sm:py-3.5 sm:text-sm">
        <p className="flex-1 basis-full leading-relaxed text-muted-foreground sm:basis-auto">
          {ar
            ? "نودّ استخدام Google Analytics لنعرف كيف يصل الناس إلى الموقع. لا إعلانات ولا بيع للبيانات، ولن يعمل إلا إذا وافقت."
            : "We'd like to use Google Analytics to learn how people find the site. No ads and no data sales, and it runs only if you agree."}{" "}
          <Link
            to={hrefOf(ar ? "ar" : "en", "privacy")}
            className="font-bold text-primary underline underline-offset-4"
          >
            {ar ? "التفاصيل" : "Read more"}
          </Link>
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => choose("denied")}
            className="club-action inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 text-sm font-bold text-foreground transition-transform hover:-translate-y-0.5 sm:px-5"
          >
            {ar ? "لا، شكرًا" : "No thanks"}
          </button>
          <button
            type="button"
            onClick={() => choose("granted")}
            className="club-action inline-flex min-h-11 items-center justify-center rounded-full bg-brand-gradient px-4 text-sm font-bold text-white shadow-card transition-transform hover:-translate-y-0.5 sm:px-5"
          >
            {ar ? "موافق" : "Allow"}
          </button>
        </div>
      </div>
    </div>
  );
}
