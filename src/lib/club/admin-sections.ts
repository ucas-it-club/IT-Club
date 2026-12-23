import { canManageNews } from "./admin-access";
import { collections, labels, type ContentCollection } from "./model";

type Name = readonly [ar: string, en: string];
type Section =
  | ContentCollection
  | "dashboard"
  | "achievements"
  | "media"
  | "contributions"
  | "responses"
  | "resources"
  | "joinRequests"
  | "contactMessages"
  | "feedback"
  | "settings"
  | "admins";
type Tab = readonly [Section, Name];

export type AdminSections = {
  title: Name;
  label: Name;
  tabs: readonly [Tab, ...Tab[]];
  stats: readonly ContentCollection[];
  standalone: boolean;
};

const achievements: Tab = ["achievements", ["إنجازات النادي", "Achievements"]];
const media: Tab = ["media", ["مكتبة الصور", "Media library"]];
const contributions: Tab = ["contributions", ["المساهمات", "Contributions"]];
const responses: Tab = ["responses", ["ردود النماذج", "Form responses"]];
const club: Name = ["لوحة إدارة النادي", "Club administration"];
const events: Name = ["لجنة الفعاليات", "Events committee"];
const communications: Name = ["العلاقات العامة والإعلام", "Public relations and media"];
const news: Tab = ["news", labels.news];
const partners: Tab = ["partners", ["الشراكات", "Partnerships"]];
export const mediaTitle: Name = ["لوحة لجنة الإعلام", "Media committee"];

function generalTabs(role: "editor" | "super_admin"): [Tab, ...Tab[]] {
  return [
    ["dashboard", ["نظرة عامة", "Overview"]],
    achievements,
    media,
    ...collections
      .filter((key) => key !== "news" || canManageNews(role))
      .map((key): Tab => [key, labels[key]]),
    ["resources", ["مصادر التعلّم", "Learning resources"]],
    contributions,
    responses,
    ["joinRequests", ["طلبات الانضمام", "Applications"]],
    ["contactMessages", ["الرسائل", "Messages"]],
    ["feedback", ["ملاحظات الموقع", "Site feedback"]],
  ];
}

const workspaces: Record<string, AdminSections> = {
  super_admin: {
    title: club,
    label: ["مدير عام", "Super admin"],
    tabs: [
      ...generalTabs("super_admin"),
      ["settings", ["إعدادات الموقع", "Site settings"]],
      ["admins", ["المحررون", "Editors"]],
    ],
    stats: collections,
    standalone: false,
  },
  editor: {
    title: club,
    label: ["محرر", "Editor"],
    tabs: generalTabs("editor"),
    stats: collections,
    standalone: false,
  },
  events_editor: {
    title: events,
    label: events,
    tabs: [
      ["events", labels.events],
      responses,
      contributions,
      ["members", ["أعضاء لجنة الأنشطة", "Activities members"]],
      achievements,
      ["media", ["صور الفعاليات", "Event media"]],
    ],
    stats: ["events"],
    standalone: false,
  },
  communications_editor: {
    title: communications,
    label: communications,
    tabs: [
      news,
      partners,
      responses,
      ["members", ["أعضاء العلاقات العامة والإعلام", "Communications members"]],
      achievements,
      media,
    ],
    stats: ["news", "partners"],
    standalone: false,
  },
  partnerships_editor: {
    title: ["لوحة لجنة الشراكات", "Partnerships committee"],
    label: ["لجنة الشراكات", "Partnerships committee"],
    tabs: [partners, achievements, ["media", ["صور الشراكات", "Partnership media"]]],
    stats: ["partners"],
    standalone: false,
  },
  media_editor: {
    title: mediaTitle,
    label: ["لجنة الإعلام", "Media committee"],
    tabs: [news],
    stats: [],
    standalone: true,
  },
};

export function adminSections(role: string): AdminSections | null {
  return Object.prototype.hasOwnProperty.call(workspaces, role) ? (workspaces[role] ?? null) : null;
}
