import { z } from "zod";

const visibleContent = (value: string) =>
  value
    .replace(/^::club-rich-text-v1::/, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&(nbsp|#160);/gi, " ")
    .trim();

const pairColumns = [
  "title",
  "title_en",
  "description",
  "description_en",
  "summary",
  "summary_en",
  "event_type",
  "event_type_en",
  "name",
  "name_en",
];

export function blankPairsToNull<T extends Record<string, unknown>>(row: T): T {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      pairColumns.includes(key) && typeof value === "string" && !visibleContent(value)
        ? null
        : value,
    ]),
  ) as T;
}

export const collections = ["members", "events", "news", "partners"] as const;

export type ContentCollection = (typeof collections)[number];

export type Lang = "ar" | "en";

export type Pair = readonly [ar: string, en: string];

export const inLang =
  (lang: Lang) =>
  ([a, e]: Pair) =>
    lang === "ar" ? a : e;

export const collegeUrl: Record<Lang, string> = {
  ar: "https://www.ucas.edu.ps/",
  en: "https://en.ucas.edu.ps/",
};

export type Content = {
  id: string;
  publicationStatus?: "draft" | "published";
  slug?: string;
  title: string;
  title_en: string;
  description: string;
  description_en: string;
  category?: string;
  year?: number;
  date?: string;
  summary?: string;
  summary_en?: string;
  images?: string[];
  featured?: boolean;
  technologies?: string[];
  memberIds?: string[];
  role?: string;
  role_en?: string;
  profileEnabled?: boolean;
  showOnTeam?: boolean;
  committee?: string;
  isFounder?: boolean;
  displayOrder?: number;
  memberStatus?: MemberStatus;
  certificateName_en?: string;
  major?: string;
  graduationYear?: number;
  joinedOn?: string;
  behanceUrl?: string;
  websiteUrl?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  demoUrl?: string;
  apkUrl?: string;
  partnershipType?: string;
  partnershipType_en?: string;
  status?: string;
  eventTime?: string;
  durationMinutes?: number;
  eventType?: string;
  eventType_en?: string;
  presenterName?: string;
  presenterName_en?: string;
  presenterBio?: string;
  presenterBio_en?: string;
  people?: EventPerson[];
  eventRegistration?: EventRegistration;
  attendeeCount?: number;
  campusBranch?: CampusBranch;
  partnerIds?: string[];
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
};

export type EventPerson = {
  id?: string | undefined;
  memberId?: string | undefined;
  role: "presenter" | "organizer" | ContributionRole;
  name?: string | undefined;
  name_en?: string | undefined;
  bio?: string | undefined;
  bio_en?: string | undefined;
  linkedinUrl?: string | undefined;
  githubUrl?: string | undefined;
  details?: string | undefined;
  hours?: number | undefined;
  proofUrl?: string | undefined;
  approvedBy?: string | undefined;
  showOnEventPage?: boolean | undefined;
};

export const contributionRoles = [
  ["media_coverage", "تغطية إعلامية", "Media coverage"],
  ["design", "تصميم", "Design"],
  ["coordination", "تنسيق", "Coordination"],
] as const;
export type ContributionRole = (typeof contributionRoles)[number][0];

export function eventPeople(event: Content, role: EventPerson["role"]): EventPerson[] {
  const legacy: EventPerson[] =
    event.presenterName || event.presenterName_en
      ? [
          {
            role: "presenter",
            name: event.presenterName,
            name_en: event.presenterName_en,
            bio: event.presenterBio,
            bio_en: event.presenterBio_en,
          },
        ]
      : [];

  return (event.people ?? legacy).filter((person) => person.role === role);
}

export function publicPeople(people: EventPerson[]): EventPerson[] {
  return people
    .filter(
      (person) =>
        person.showOnEventPage !== false &&
        (person.role === "presenter" || person.role === "organizer"),
    )
    .map(({ details: _d, hours: _h, proofUrl: _p, approvedBy: _a, ...person }) => person);
}

export function pick(lang: Lang, ar: string | undefined, en: string | undefined) {
  const [first, second] = lang === "en" ? [en, ar] : [ar, en];

  return (first?.trim() ? first : second?.trim() ? second : "") || "";
}

export function personField(person: EventPerson, key: "name" | "bio", lang: Lang) {
  return pick(lang, person[key], person[`${key}_en`]).trim();
}

export const maxEventPeople = 6;

export const campusBranches = ["male", "female", "both"] as const;
export type CampusBranch = (typeof campusBranches)[number];

export const memberStatuses = ["active", "inactive", "alumni", "withdrawn"] as const;
export type MemberStatus = (typeof memberStatuses)[number];

export function membershipLength(joinedOn: string | undefined, today: string) {
  const parts = (date: string | undefined) => /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? "");
  const from = parts(joinedOn),
    to = parts(today);
  if (!from || !to || today < joinedOn!) return null;
  const [, y1, m1, d1] = from.map(Number) as number[],
    [, y2, m2, d2] = to.map(Number) as number[];
  const months = (y2! - y1!) * 12 + (m2! - m1!) - (d2! < d1! ? 1 : 0);
  return { years: Math.floor(months / 12), months: months % 12 };
}

export type EventRegistration = {
  enabled: boolean;
  nameEnabled: boolean;
  phoneEnabled: boolean;
  attendanceEnabled: boolean;
};

export const defaultEventRegistration: EventRegistration = {
  enabled: false,
  nameEnabled: true,
  phoneEnabled: true,
  attendanceEnabled: true,
};

const side = z
  .string()
  .trim()
  .max(100)
  .refine((value) => value === "" || value.length >= 2);

export const eventDetailsSchema = z
  .object({
    eventTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    durationMinutes: z.coerce.number().int().min(1).max(1440),
    eventType: side,
    eventType_en: side,
  })
  .strict()
  .refine((value) => value.eventType || value.eventType_en, { path: ["eventType"] });

export const eventSignupSchema = z
  .object({
    name: z.string().trim().max(200).optional(),
    countryCode: z.enum(["970", "972"]).optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\d{7,10}$/)
      .optional(),
    attendance: z.literal("yes").optional(),
  })
  .strict();

export type Settings = {
  registrationOpen?: boolean;
  teamVisible?: boolean;
  vision: string;
  vision_en: string;
  mission: string;
  mission_en: string;
  goals: string;
  goals_en: string;
  email: string;
  facebook: string;
  instagram: string;
  linkedin: string;
  github: string;
};

export const applicationsOpen = (settings: Settings) => settings.registrationOpen === true;

export const emptySettings: Settings = {
  teamVisible: true,
  vision: "",
  vision_en: "",
  mission: "",
  mission_en: "",
  goals: "",
  goals_en: "",
  email: "",
  facebook: "",
  instagram: "",
  linkedin: "",
  github: "",
};

export const labels: Record<ContentCollection, [string, string]> = {
  members: ["الفريق", "Team"],
  events: ["الفعاليات", "Events"],
  news: ["الأخبار", "News"],
  partners: ["الشراكات", "Partners"],
};

export const categories = [
  ["mobile", "تطبيقات الموبايل", "Mobile apps"],
  ["web", "مواقع الويب", "Websites"],
  ["games", "الألعاب", "Games"],
  ["multimedia", "الوسائط المتعددة", "Multimedia"],
] as const;

export const majors = [
  "تصميم و برمجة تطبيقات الموبايل",
  "تصميم و برمجة الألعاب الموبايل",
  "تصميم و برمجة صفحات الويب",
  "تكنولوجيا الوسائط المتعددة",
] as const;

export const majorEnglishLabels: Record<(typeof majors)[number], string> = {
  "تصميم و برمجة تطبيقات الموبايل": "Mobile Application Design and Programming",
  "تصميم و برمجة الألعاب الموبايل": "Mobile Game Design and Programming",
  "تصميم و برمجة صفحات الويب": "Web Page Design and Programming",
  "تكنولوجيا الوسائط المتعددة": "Multimedia Technology",
};

export const committees = [
  ["media", "الإعلام", "Media"],
  ["relations", "العلاقات العامة", "Public relations"],
  ["activities", "الأنشطة", "Activities"],
] as const;

type PairKey = "title" | "description" | "summary" | "role" | "partnershipType" | "eventType";

export function local(item: Content, key: PairKey, lang: Lang) {
  return pick(lang, item[key], item[`${key}_en`]);
}

export function shownLang(item: Content, key: PairKey, lang: Lang): Lang {
  const own = lang === "en" ? item[`${key}_en`] : item[key];

  if (own?.trim() || !local(item, key, lang)) return lang;

  return lang === "en" ? "ar" : "en";
}

export function fallbackAttrs(item: Content, key: PairKey, lang: Lang) {
  const shown = shownLang(item, key, lang);

  const dir: "rtl" | "ltr" = shown === "ar" ? "rtl" : "ltr";

  return shown === lang ? {} : { lang: shown, dir };
}

export function safeUrl(value: string | undefined) {
  if (!value) return undefined;

  try {
    const u = new URL(value);

    return u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}

const text = z.string().trim().min(2).max(200);

export const contactSchema = z.object({
  name: text,
  email: z.string().trim().email().max(254),
  message: z.string().trim().min(10).max(4000),
});

export const joinSchema = z.object({
  fullName: text,
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .regex(/@smail\.ucas\.edu\.ps$/),
  phone: z.string().regex(/^(?:05[69][0-9]{6,7})?$/),
  studentId: z
    .string()
    .trim()
    .regex(/^[0-9]{9}$/),
  major: z.enum(majors),
  preferredCommittee: z.enum(["media", "relations", "activities"]),
  message: z.string().trim().min(10).max(4000),
});

const longText = z.string().trim().min(10).max(1000);

export const applicationSchema = z
  .object({
    committee: z.enum(["media", "relations", "activities"]),
    fullName: text,
    studentId: z
      .string()
      .trim()
      .regex(/^[0-9]{9}$/),
    major: z.enum(majors),
    studyYear: z.enum(["1", "2", "3", "4"]),
    whatsapp: z.string().regex(/^\+[0-9]{8,16}$/),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email()
      .max(254)
      .regex(/@smail\.ucas\.edu\.ps$/),
    why: longText.optional(),
    contribution: z.string().trim().min(10).max(1000).optional(),
    skills: longText.optional(),
    roles: z.array(z.string().min(1).max(100)).min(1).max(12),
    experience: z.string().trim().max(1000).optional(),
    hasExperience: z.enum(["yes", "no"]).optional(),
    commitment: z.enum(["full", "organised", "difficulty", "unsure"]).optional(),
    hours: z.enum(["lt2", "2to4", "4to6", "gt6", "variable"]).optional(),
    lateTask: longText.optional(),
    outsidePreference: longText.optional(),
    eventIdea: longText.optional(),
    workshopPrep: longText.optional(),
    initiative: longText.optional(),
    teamIssue: longText.optional(),
    eventChange: longText.optional(),
    portfolio: z.union([z.literal(""), z.string().trim().url().startsWith("https://").max(300)]),
    leadership: z.string().trim().max(1000),
  })
  .superRefine((value, ctx) => {
    const required =
      value.committee === "activities"
        ? [
            "why",
            "contribution",
            "skills",
            "commitment",
            "hours",
            "lateTask",
            "outsidePreference",
            "eventIdea",
            "workshopPrep",
            "initiative",
            "teamIssue",
            "eventChange",
          ]
        : ["why", "skills", "experience"];
    for (const key of required) {
      const answer = value[key as keyof typeof value];
      const minLength = key === "experience" || key === "commitment" || key === "hours" ? 1 : 10;
      if (typeof answer !== "string" || answer.trim().length < minLength) {
        ctx.addIssue({ code: "custom", path: [key], message: "Required answer" });
      }
    }
    if (value.committee === "activities" && !value.hasExperience) {
      ctx.addIssue({ code: "custom", path: ["hasExperience"], message: "Required answer" });
    }
    if (
      value.committee === "activities" &&
      value.hasExperience === "yes" &&
      (!value.experience || value.experience.trim().length < 10)
    ) {
      ctx.addIssue({ code: "custom", path: ["experience"], message: "Required answer" });
    }
  });

export function isUnavailableSection(
  path: string,
  data: Record<ContentCollection, Content[]>,
  settings?: Pick<Settings, "teamVisible">,
) {
  return (
    (path === "members" && settings?.teamVisible === false) ||
    ((collections as readonly string[]).includes(path) && !data[path as ContentCollection].length)
  );
}

export const kindsFor = (kind: ContentCollection): ContentCollection[] =>
  kind === "news" ? ["news", "events"] : kind === "events" ? ["events", "news"] : [kind];

export function publicIndexOrder(items: Content[], kind: ContentCollection) {
  const created = (item: Content) => item.createdAt || item.date || item.id;

  return [...items].sort((a, b) => {
    if (kind === "events" || kind === "news") {
      const byDate = (a.date || a.createdAt || "").localeCompare(b.date || b.createdAt || "");
      return byDate || created(a).localeCompare(created(b)) || a.id.localeCompare(b.id);
    }

    if (kind === "members") {
      const boardA = a.isFounder || a.committee === "administrative" ? 0 : 1;
      const boardB = b.isFounder || b.committee === "administrative" ? 0 : 1;
      if (boardA !== boardB) return boardA - boardB;
      if (boardA === 0)
        return (
          (a.displayOrder ?? 10000) - (b.displayOrder ?? 10000) ||
          created(a).localeCompare(created(b)) ||
          a.id.localeCompare(b.id)
        );
      const committeeA = committees.findIndex(([key]) => key === a.committee);
      const committeeB = committees.findIndex(([key]) => key === b.committee);
      return (
        (committeeA < 0 ? committees.length : committeeA) -
          (committeeB < 0 ? committees.length : committeeB) ||
        created(a).localeCompare(created(b)) ||
        a.id.localeCompare(b.id)
      );
    }

    return created(a).localeCompare(created(b)) || a.id.localeCompare(b.id);
  });
}

export function publicItemIndex(
  data: Record<ContentCollection, Content[]>,
  kind: ContentCollection,
  item: Pick<Content, "id">,
) {
  return publicIndexOrder(data[kind], kind).findIndex((candidate) => candidate.id === item.id) + 1;
}

export function findItem(
  data: Record<ContentCollection, Content[]>,
  kind: ContentCollection,
  ref: string,
) {
  if (/^[1-9][0-9]*$/.test(ref)) {
    const item = publicIndexOrder(data[kind], kind)[Number(ref) - 1];
    if (item) return { kind, item };
  }

  for (const k of kindsFor(kind)) {
    const item = data[k].find((x) => x.slug === ref || x.id === ref);

    if (item) return { kind: k, item };
  }

  return undefined;
}

const titleSide = z
  .string()
  .trim()
  .max(200)
  .refine((value) => value === "" || value.length >= 2);

const descriptionSide = z
  .string()
  .trim()
  .max(20000)
  .refine((value) => visibleContent(value).length !== 1);

export const contentSchema = z
  .object({
    displayOrder: z.number().int().min(1).max(9999).optional(),
    title: titleSide,
    title_en: titleSide,
    description: descriptionSide,
    description_en: descriptionSide,
  })
  .passthrough()
  .refine((value) => value.title || value.title_en, { path: ["title"] })
  .refine((value) => visibleContent(value.description) || visibleContent(value.description_en), {
    path: ["description"],
  });
