import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

export const THEME_COOKIE = "ucas-theme";

export type Theme = "dark" | "light";

function readCookie(name: string): string | undefined {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

declare global {
  interface Window {
    __ssrTheme?: Theme;
  }
}

export const readTheme = createIsomorphicFn()
  .server((): Theme => (getCookie(THEME_COOKIE) === "dark" ? "dark" : "light"))
  .client(
    (): Theme => window.__ssrTheme ?? (readCookie(THEME_COOKIE) === "dark" ? "dark" : "light"),
  );

export function writePrefCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}
