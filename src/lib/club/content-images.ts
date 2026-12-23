import type { Content } from "./model";

function safeHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function contentImageUrls(item: Pick<Content, "images">) {
  const urls = item.images?.map(safeHttpsUrl).filter((url): url is string => Boolean(url)) ?? [];

  return [...new Set(urls)];
}
