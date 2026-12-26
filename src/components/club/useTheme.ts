import { useState, useEffect } from "react";
import { readTheme, THEME_COOKIE, writePrefCookie } from "@/lib/club/prefs";
export function useTheme() {
  const [dark, setDark] = useState(() => readTheme() === "dark");
  useEffect(() => {
    const sync = () => setDark(document.documentElement.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.style.colorScheme = next ? "dark" : "light";
    setDark(next);
    writePrefCookie(THEME_COOKIE, next ? "dark" : "light");
    try {
      localStorage.setItem("ucas-theme", next ? "dark" : "light");
    } catch {}
  };
  return { dark, toggle };
}
