import type { QueryClient } from "@tanstack/react-query";
import { safeUrl, type Content } from "@/lib/club/model";

export type SaveInput = {
  ar: boolean;
  values: Record<string, string>;
  value: Omit<Content, "id">;
  queryClient: QueryClient;
  persist: (value: Omit<Content, "id">) => Promise<string>;
};

export function addLinks(
  { ar, values, value }: SaveInput,
  keys: readonly ("websiteUrl" | "githubUrl" | "linkedinUrl" | "behanceUrl")[],
) {
  for (const key of keys) {
    const url = values[key]?.trim();
    if (!url) continue;
    if (!safeUrl(url)) return ar ? "استخدم روابط HTTPS صحيحة." : "Use valid HTTPS links.";
    value[key] = url;
  }
  return undefined;
}

export const articleData = ({ values }: Pick<SaveInput, "values">): Partial<Content> => {
  const data: Partial<Content> = { date: values["date"] || "" };
  for (const key of ["summary", "summary_en"] as const) {
    const summary = values[key]?.trim();
    if (summary) data[key] = summary;
  }
  return data;
};
