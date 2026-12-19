import { isTestMode } from "./ask-track";

const id = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim() || "G-Z3XCTMK9RW";

export const CONSENT_KEY = "ucas-analytics";
export type Consent = "granted" | "denied";

type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

let started = false;

export function readConsent(): Consent | null {
  try {
    const value = localStorage.getItem(CONSENT_KEY);

    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

export function startAnalytics(): void {
  if (
    started ||
    id === "off" ||
    !import.meta.env.PROD ||
    /^id-preview--|\.lovableproject\.com$/.test(location.hostname) ||
    isTestMode() ||
    readConsent() !== "granted"
  )
    return;

  started = true;
  const w = window as GtagWindow;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
  w.gtag("js", new Date());
  w.gtag("config", id, { allow_google_signals: false, allow_ad_personalization_signals: false });

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
}

export function setConsent(choice: Consent): void {
  try {
    localStorage.setItem(CONSENT_KEY, choice);
  } catch {}

  if (choice === "granted") return startAnalytics();

  const parts = location.hostname.split(".");
  const names = document.cookie
    .split("; ")
    .map((cookie) => cookie.split("=")[0] ?? "")
    .filter((name) => name.startsWith("_ga"));

  for (const name of names) {
    document.cookie = `${name}=; path=/; max-age=0`;
    for (let i = 0; i < parts.length - 1; i++)
      document.cookie = `${name}=; path=/; max-age=0; domain=.${parts.slice(i).join(".")}`;
  }
}
