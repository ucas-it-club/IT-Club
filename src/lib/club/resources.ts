import { z } from "zod";
import { blankPairsToNull, categories, safeUrl, type Pair } from "./model";
import { changed, supabase } from "./supabase";

export const resourceTracks = [
  ...categories,
  ["cs-ai", "علوم الحاسوب والذكاء الاصطناعي", "CS and AI"],
  ["security", "الأمن السيبراني", "Cybersecurity"],
] as const;

export const resourceTypes = {
  course: ["دورة", "Course"],
  roadmap: ["خارطة طريق", "Roadmap"],
  docs: ["توثيق", "Docs"],
  video: ["فيديو", "Video"],
  book: ["كتاب", "Book"],
} as const satisfies Record<string, Pair>;

export const resourceLevels = {
  beginner: ["مبتدئ", "Beginner"],
  intermediate: ["متوسط", "Intermediate"],
  advanced: ["متقدم", "Advanced"],
} as const satisfies Record<string, Pair>;

export const resourceLanguages = {
  ar: ["العربية", "Arabic"],
  en: ["الإنجليزية", "English"],
} as const satisfies Record<string, Pair>;

export const resourceCosts = {
  free: ["مجاني", "Free"],
  free_tier: ["جزء منه مجاني", "Free tier"],
} as const satisfies Record<string, Pair>;

export const resourceStatuses = {
  draft: ["مسودة", "Draft"],
  published: ["منشور", "Published"],
} as const satisfies Record<string, Pair>;

export type Resource = {
  id: string;
  title: string;
  title_en: string;
  description: string;
  description_en: string;
  url: string;
  track: (typeof resourceTracks)[number][0];
  type: keyof typeof resourceTypes;
  level: keyof typeof resourceLevels;
  content_language: keyof typeof resourceLanguages;
  cost: keyof typeof resourceCosts;
  featured: boolean;
  display_order: number | null;
  status: keyof typeof resourceStatuses;
};

const title = z
  .string()
  .trim()
  .refine((value) => !value || (value.length >= 2 && value.length <= 200));
const description = z.string().max(300);
const schema = z.object({
  title,
  title_en: title,
  description,
  description_en: description,
  url: z
    .string()
    .max(2000)
    .refine((value) => !/\s/.test(value) && !!safeUrl(value) && value.startsWith("https://")),
  display_order: z.number().int().min(1).max(9999).nullable(),
});

const problems: Record<keyof z.infer<typeof schema>, Pair> = {
  title: ["العنوان العربي من 2 إلى 200 حرف.", "The Arabic title must be 2 to 200 characters."],
  title_en: [
    "العنوان الإنجليزي من 2 إلى 200 حرف.",
    "The English title must be 2 to 200 characters.",
  ],
  description: [
    "الوصف العربي 300 حرف كحد أقصى.",
    "The Arabic description is 300 characters at most.",
  ],
  description_en: [
    "الوصف الإنجليزي 300 حرف كحد أقصى.",
    "The English description is 300 characters at most.",
  ],
  url: ["أدخل رابطًا يبدأ بـ https://", "Enter a link that starts with https://"],
  display_order: ["الترتيب رقم صحيح من 1 إلى 9999.", "The order is a whole number from 1 to 9999."],
};

export function resourceProblem(value: Omit<Resource, "id">): Pair | null {
  if (!value.title.trim() && !value.title_en.trim())
    return ["أدخل العنوان بالعربية أو الإنجليزية.", "Enter the title in Arabic or English."];
  const issue = schema.safeParse(value).error?.issues[0];
  return issue ? problems[issue.path[0] as keyof typeof problems] : null;
}

const levels = Object.keys(resourceLevels);

export function groupResources(items: Resource[]) {
  const sorted = [...items].sort(
    (a, b) =>
      Number(b.type === "roadmap") - Number(a.type === "roadmap") ||
      (a.display_order ?? Infinity) - (b.display_order ?? Infinity) ||
      levels.indexOf(a.level) - levels.indexOf(b.level) ||
      (a.title_en || a.title).localeCompare(b.title_en || b.title),
  );
  return resourceTracks
    .map((track) => [track, sorted.filter((item) => item.track === track[0])] as const)
    .filter(([, group]) => group.length > 0);
}

const columns =
  "id,title,title_en,description,description_en,url,track,type,level,content_language,cost,featured,display_order,status";

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function loadResources() {
  const { data, error } = await supabase().from("club_resources").select(columns);
  check(error);
  return ((data || []) as unknown as Record<string, unknown>[]).map((row) => ({
    ...row,
    title: row["title"] ?? "",
    title_en: row["title_en"] ?? "",
    description: row["description"] ?? "",
    description_en: row["description_en"] ?? "",
  })) as Resource[];
}

export async function saveResource({ id, ...value }: Resource) {
  const row = blankPairsToNull(value);
  const query = id
    ? supabase().from("club_resources").update(row).eq("id", id)
    : supabase().from("club_resources").insert(row);
  const { error } = await query.select("id").single();
  check(error);
  changed();
}

export async function removeResource(id: string) {
  const { error } = await supabase()
    .from("club_resources")
    .delete()
    .eq("id", id)
    .select("id")
    .single();
  check(error);
  changed();
}
