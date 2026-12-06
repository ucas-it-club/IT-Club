import { publicItemIndex, type Content, type ContentCollection, type Lang } from "./model";

const segments: Record<string, string> = { members: "team" };
const pages: Record<string, string> = { team: "members" };

export function langOf(pathname: string): Lang {
  return pathname === "/en" || pathname.startsWith("/en/") ? "en" : "ar";
}

export function pageOf(pathname: string): string {
  const rest = pathname.replace(/^\/en(?=\/|$)/, "").replace(/^\/+|\/+$/g, "");
  const [first = "", ...tail] = rest.split("/");

  return [pages[first] ?? first, ...tail].filter(Boolean).join("/");
}

export function hrefOf(lang: Lang, page: string): string {
  const [first = "", ...tail] = page.split("/").filter(Boolean);
  const path = [segments[first] ?? first, ...tail].filter(Boolean).join("/");
  const prefix = lang === "en" ? "/en" : "";

  return path ? `${prefix}/${path}` : prefix || "/";
}

export function itemPage(
  kind: ContentCollection,
  item: Pick<Content, "id" | "slug">,
  data: Record<ContentCollection, Content[]>,
) {
  if (kind === "members") return `${kind}/${item.slug || item.id}`;
  return `${kind}/${publicItemIndex(data, kind, item)}`;
}

export function otherLangHref(pathname: string): string {
  const lang = langOf(pathname);

  return hrefOf(lang === "ar" ? "en" : "ar", pageOf(pathname));
}
