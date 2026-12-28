import type { AdminSections } from "./admin-sections";
import { resolvePage } from "./dashboard";

const groups = [
  { key: "overview", label: ["نظرة عامة", "Overview"], items: ["dashboard", "agenda"] },
  {
    key: "content",
    label: ["المحتوى", "Content"],
    items: ["news", "events", "achievements", "media", "partners", "resources"],
  },
  { key: "people", label: ["الأشخاص", "People"], items: ["members", "admins", "contributions"] },
  {
    key: "inbox",
    label: ["صندوق الوارد", "Inbox"],
    items: ["review", "responses", "joinRequests", "contactMessages", "feedback"],
  },
  { key: "settings", label: ["الإعدادات", "Settings"], items: ["settings"] },
] as const;

export function navigationGroups(tabs: AdminSections["tabs"]) {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((id) => resolvePage(id, tabs) === id),
    }))
    .filter((group) => group.items.length);
}
