import { ensureEventSheet } from "@/lib/club/sheets";
import {
  campusBranches,
  memberStatuses,
  eventDetailsSchema,
  type Content,
  type ContentCollection,
  type EventRegistration,
} from "@/lib/club/model";

export type ContentEditorField = {
  key: keyof Content;
  ar: string;
  en: string;
  type: string;
};

export type ContentEditorContext = {
  ar: boolean;
  values: Record<string, string>;
  committee: string;
  gender: "male" | "female";
  status: string;
  eventRegistration: EventRegistration;
};

export type ContentEditorStrategy = {
  article?: boolean;
  initialArticleKind?: "events" | "news";
  member?: boolean;
  partner?: boolean;
  event?: boolean;
  fields: (ar: boolean) => ContentEditorField[];
  buildData: (context: ContentEditorContext) => { data: Partial<Content> } | { error: string };
  afterSave?: (id: string, content: Omit<Content, "id">) => Promise<void>;
  sanitizeUpdated?: (content: Content) => void;
  getSaveError?: (error: unknown, ar: boolean) => string | undefined;
};

const fields: {
  members: (ar: boolean) => ContentEditorField[];
  partners: () => ContentEditorField[];
  article: (ar: boolean, news: boolean) => ContentEditorField[];
} = {
  members: (ar: boolean) => [
    { key: "githubUrl", ar: "رابط GitHub", en: "GitHub URL", type: "url" },
    { key: "linkedinUrl", ar: "رابط LinkedIn", en: "LinkedIn URL", type: "url" },
    { key: "behanceUrl", ar: "رابط Behance", en: "Behance URL", type: "url" },
    {
      key: "certificateName_en",
      ar: "الاسم الكامل بالإنجليزية (للشهادات)",
      en: "Full English name (for certificates)",
      type: "text",
    },
    { key: "major", ar: "التخصص", en: "Major", type: "text" },
  ],
  partners: () => [
    {
      key: "partnershipType",
      ar: "نوع الشراكة بالعربية",
      en: "Partnership type in Arabic",
      type: "text",
    },
    {
      key: "partnershipType_en",
      ar: "نوع الشراكة بالإنجليزية",
      en: "Partnership type in English",
      type: "text",
    },
    { key: "websiteUrl", ar: "موقع الشريك", en: "Partner website", type: "url" },
  ],
  article: (ar: boolean, news: boolean) => [
    {
      key: "date",
      ar: news ? "تاريخ الخبر" : "موعد الفعالية",
      en: news ? "News date" : "Event date",
      type: "date",
    },
  ],
};

const articleData = ({ values }: ContentEditorContext): Partial<Content> => {
  const data: Partial<Content> = { date: values["date"] || "" };
  for (const key of ["summary", "summary_en"] as const) {
    const summary = values[key]?.trim();
    if (summary) data[key] = summary;
  }
  return data;
};

const strategies: Record<ContentCollection, ContentEditorStrategy> = {
  members: {
    member: true,
    fields: fields.members,
    buildData: ({ values, committee, gender, ar }) => {
      const data: Partial<Content> = {
        role: values["role"] || "",
        role_en: values["role_en"] || "",
        profileEnabled: values["profileEnabled"] === "on",
        showOnTeam: values["showOnTeam"] === "on",
        committee,
        gender,
        isFounder: committee === "administrative",
        memberStatus: memberStatuses.find((s) => s === values["memberStatus"]) ?? "active",
      };
      // Blank optional fields stay absent, which a save writes as null.
      const branch = values["campusBranch"];
      if (branch === "male" || branch === "female") data.campusBranch = branch;
      for (const key of ["certificateName_en", "major", "joinedOn"] as const) {
        const text = values[key]?.trim();
        if (text) data[key] = text;
      }
      if (values["graduationYear"]?.trim()) {
        const year = Number(values["graduationYear"]);
        if (!Number.isInteger(year) || year < 2000 || year > 2100) {
          return {
            error: ar
              ? "سنة التخرج المتوقعة يجب أن تكون بين 2000 و2100."
              : "Expected graduation year must be from 2000 to 2100.",
          };
        }
        data.graduationYear = year;
      }
      if (data.isFounder && values["boardOrder"]?.trim()) {
        const order = Number(values["boardOrder"]);
        if (!Number.isInteger(order) || order < 1 || order > 9999) {
          return {
            error: ar
              ? "ترتيب العرض يجب أن يكون رقمًا صحيحًا من 1 إلى 9999."
              : "Display order must be an integer from 1 to 9999.",
          };
        }
        data.displayOrder = order;
      }
      return { data };
    },
    getSaveError: (error, ar) =>
      error instanceof Error && error.message.includes("club_members_data_check")
        ? ar
          ? "قاعدة البيانات ترفض بيانات العضو. تأكد من تشغيل تحديث ترتيب الهيئة الإدارية في Supabase."
          : "The database rejected member data. Check that the board order migration has been applied in Supabase."
        : undefined,
  },
  events: {
    article: true,
    initialArticleKind: "events",
    event: true,
    fields: (ar) => fields.article(ar, false),
    buildData: (context) => {
      const eventDetails = eventDetailsSchema.safeParse({
        eventTime: context.values["eventTime"],
        durationMinutes: Number(context.values["durationHours"]) * 60,
        eventType: context.values["eventType"],
        eventType_en: context.values["eventType_en"],
      });
      if (!eventDetails.success) {
        return {
          error: context.ar
            ? "أكمل معلومات الفعالية. يجب أن تكون المدة بين ربع ساعة و24 ساعة."
            : "Complete the event details. Duration must be between 0.25 and 24 hours.",
        };
      }
      const attendees = context.values["attendeeCount"]?.trim();
      const branch = campusBranches.find((b) => b === context.values["campusBranch"]);
      if (attendees && !/^\d{1,7}$/.test(attendees)) {
        return {
          error: context.ar
            ? "عدد الحضور يجب أن يكون رقمًا صحيحًا من 0 فأكثر."
            : "Attendee count must be a whole number, 0 or more.",
        };
      }
      return {
        data: {
          ...articleData(context),
          ...eventDetails.data,
          ...(attendees ? { attendeeCount: Number(attendees) } : {}),
          ...(branch ? { campusBranch: branch } : {}),
          status: context.status,
          eventRegistration: context.eventRegistration,
        },
      };
    },
    afterSave: async (id, content) => {
      if (content.status === "upcoming" && content.eventRegistration?.enabled) {
        await ensureEventSheet(id, content.title);
      }
    },
  },
  news: {
    article: true,
    initialArticleKind: "news",
    fields: (ar) => fields.article(ar, true),
    buildData: (context) => ({ data: articleData(context) }),
    sanitizeUpdated: (content) => {
      delete content.status;
    },
  },
  partners: {
    partner: true,
    fields: fields.partners,
    buildData: ({ values }) => ({
      data: {
        partnershipType: values["partnershipType"] || "",
        partnershipType_en: values["partnershipType_en"] || "",
      },
    }),
  },
};

export function contentEditorStrategy(kind: ContentCollection): ContentEditorStrategy {
  return strategies[kind];
}
