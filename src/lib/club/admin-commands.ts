import { normalizeAdminSearch } from "./admin-search";
import type { AdminSections } from "./admin-sections";
import { resolvePage } from "./dashboard";
import { collections, type Content, type ContentCollection } from "./model";

export type Result = {
  hash: string;
  title: string;
  alternate: string;
  group: "section" | "action" | "item";
  context: string;
  stamp: string;
};
export function commands(
  tabs: AdminSections["tabs"],
  entries: Record<ContentCollection, Content[]>,
  ar: boolean,
) {
  const rows: Result[] = [];
  const locale = ar ? 0 : 1;
  function add(
    hash: string,
    names: readonly string[],
    group: Result["group"],
    context = "",
    stamp = "",
  ) {
    const title = names[locale] || names[1 - locale] || "";
    if (title)
      rows.push({ hash, title, alternate: names[1 - locale] || "", group, context, stamp });
  }
  for (const id of [
    "dashboard",
    "review",
    "agenda",
    "account",
    "more",
    "add",
    "updates",
    "calendar",
  ] as const) {
    if (resolvePage(id, tabs) === id) add(id, extra[id], "section");
  }
  for (const [id, names] of tabs) {
    if (id !== "dashboard") add(id, names, "section");
    if (id === "events" || id === "news") add(id + "/new", actions[id], "action", names[locale]);
    const kind = collections.find((k) => k === id);
    if (kind)
      for (const item of entries[kind])
        add(
          kind + "/" + item.id,
          [item.title || "", item.title_en || ""],
          "item",
          names[locale],
          item.updatedAt || item.createdAt || "",
        );
  }
  return rows;
}

export function filterCommands(rows: Result[], query: string) {
  const q = normalizeAdminSearch(query);
  if (!q)
    return [
      ...rows
        .filter((r) => r.group === "item")
        .sort((a, b) => b.stamp.localeCompare(a.stamp))
        .slice(0, 5),
      ...rows.filter((r) => r.group === "action"),
      ...rows.filter((r) => r.group === "section"),
    ];
  const words = q.split(/\s+/);
  return rows
    .map((row) => {
      const score = Math.min(
        ...[row.title, row.alternate].map((name) => {
          const value = normalizeAdminSearch(name);
          return value === q
            ? 0
            : value.startsWith(q)
              ? 1
              : words.every((w) => value.includes(w))
                ? 2
                : 3;
        }),
      );
      return { row, score };
    })
    .filter((match) => match.score < 3)
    .sort((a, b) => a.score - b.score)
    .map((match) => match.row);
}

export function shortcut(e: KeyboardEvent, typing: boolean) {
  if (e.defaultPrevented || e.isComposing || e.altKey) return;
  if (e.ctrlKey || e.metaKey) {
    if (e.shiftKey || (e.ctrlKey && e.metaKey)) return;
    if (e.code === "KeyK" || e.key?.toLowerCase() === "k") return "search";
    if (e.code === "KeyS" || e.key?.toLowerCase() === "s") return "save";
  } else if (!typing && e.key === "?") return "help";
  return undefined;
}

export const extra = {
  dashboard: ["نظرة عامة", "Overview"],
  review: ["صندوق المراجعة", "Review inbox"],
  agenda: ["أجندة النادي", "Club agenda"],
  more: ["كل الأقسام", "All sections"],
  add: ["إضافة جديدة", "Add new"],
  search: ["البحث", "Search"],
  calendar: ["التقويم", "Calendar"],
  updates: ["أحدث المحتوى", "Latest content"],
  account: ["حسابي", "My account"],
} as const;
export const actions = {
  members: ["إضافة عضو", "Add member"],
  events: ["إنشاء فعالية", "Create event"],
  news: ["كتابة خبر", "Write news"],
  partners: ["إضافة شراكة", "Add partnership"],
  media: ["رفع صورة", "Upload image"],
  achievements: ["الإنجازات", "Achievements"],
  contributions: ["المساهمات", "Contributions"],
} as const;
