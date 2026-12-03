import { z } from "zod";

const visibleContent = (value: string) =>
  value
    .replace(/^::club-rich-text-v1::/, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&(nbsp|#160);/gi, " ")
    .trim();

export const collections = ["members", "events", "news", "partners"] as const;

export type ContentCollection = (typeof collections)[number];

export type Lang = "ar" | "en";

/** The parent college's site, in each language. */
export const collegeUrl: Record<Lang, string> = {
  ar: "https://www.ucas.edu.ps/",
  en: "https://en.ucas.edu.ps/",
};

export type Content = {
  id: string;
  publicationStatus?: "draft" | "published";
  /** Readable URL name for news, events, partners, and member profiles. */
  slug?: string;
  title: string;
  title_en: string;
  description: string;
  description_en: string;
  category?: string;
  year?: number;
  date?: string;
  /** News and events: optional meta description; the body's opening is used otherwise. */
  summary?: string;
  summary_en?: string;
  images?: string[];
  /** News: leads the home page. Loaded only; the admin toggle is issue #29. */
  featured?: boolean;
  /** Public Google Drive image URLs used by news and events. */
  driveImageUrls?: string[];
  technologies?: string[];
  memberIds?: string[];
  role?: string;
  role_en?: string;
  /** Whether visitors can open this member's individual profile page. */
  profileEnabled?: boolean;
  /** Members: listed on the public team page; imported members start hidden (issue #55). */
  showOnTeam?: boolean;
  committee?: string;
  gender?: "male" | "female";
  isFounder?: boolean;
  displayOrder?: number;
  /** Members: active, inactive, alumni or withdrawn (issue #96). */
  memberStatus?: MemberStatus;
  /** Members: full English name printed on certificates. */
  certificateName_en?: string;
  major?: string;
  graduationYear?: number;
  /** Members: YYYY-MM-DD; membership length is counted from it. */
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
  /** Event-only local time, stored as 24-hour HH:MM. */
  eventTime?: string;
  /** Event-only duration in whole minutes. */
  durationMinutes?: number;
  eventType?: string;
  eventType_en?: string;
  presenterName?: string;
  presenterName_en?: string;
  presenterBio?: string;
  presenterBio_en?: string;
  /** Events: presenters and organizers in display order, from club_event_people. */
  people?: EventPerson[];
  eventRegistration?: EventRegistration;
  /** Events: how many attended, entered by admins. */
  attendeeCount?: number;
  campusBranch?: CampusBranch;
  /** Events: linked club_partners ids, from club_event_partners. */
  partnerIds?: string[];
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
};

/**
 * One presenter or organizer. Name, bio and links are copied from the member when
 * one is picked, so later profile edits do not change past events.
 */
export type EventPerson = {
  /** club_event_people id; sent back on save so the row keeps its approver. */
  id?: string | undefined;
  memberId?: string | undefined;
  role: "presenter" | "organizer" | ContributionRole;
  name?: string | undefined;
  name_en?: string | undefined;
  bio?: string | undefined;
  bio_en?: string | undefined;
  linkedinUrl?: string | undefined;
  githubUrl?: string | undefined;
  /** Admin-only Contribution fields; visitors cannot read them. */
  details?: string | undefined;
  hours?: number | undefined;
  proofUrl?: string | undefined;
  approvedBy?: string | undefined;
  /** Presenters and organizers only; other roles never show on the Event page. */
  showOnEventPage?: boolean | undefined;
};

/** Contributions that are never listed on the Event page. */
export const contributionRoles = [
  ["media_coverage", "تغطية إعلامية", "Media coverage"],
  ["design", "تصميم", "Design"],
  ["coordination", "تنسيق", "Coordination"],
] as const;
export type ContributionRole = (typeof contributionRoles)[number][0];

/** An event's people in one role. Before club_event_people loads, the old single presenter. */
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

/** What visitors may see of an event's Contributions: shown presenters and organizers. */
export function publicPeople(people: EventPerson[]): EventPerson[] {
  return people
    .filter(
      (person) =>
        person.showOnEventPage !== false &&
        (person.role === "presenter" || person.role === "organizer"),
    )
    .map(({ details: _d, hours: _h, proofUrl: _p, approvedBy: _a, ...person }) => person);
}

/** The visitor's language, else the other one. */
export function personField(person: EventPerson, key: "name" | "bio", lang: Lang) {
  const arabic = person[key]?.trim() || "";
  const english = person[`${key}_en`]?.trim() || "";

  return lang === "en" ? english || arabic : arabic || english;
}

export const maxEventPeople = 6;

export const campusBranches = ["male", "female", "both"] as const;
export type CampusBranch = (typeof campusBranches)[number];

export const memberStatuses = ["active", "inactive", "alumni", "withdrawn"] as const;
export type MemberStatus = (typeof memberStatuses)[number];

/**
 * Whole years and months a member has been in the club, from YYYY-MM-DD `joinedOn` to
 * YYYY-MM-DD `today`; null when blank, malformed or in the future. Parsed as text, so time
 * zones cannot shift a day.
 */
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

export const eventRegistrationSchema = z.object({
  enabled: z.boolean(),
  nameEnabled: z.boolean(),
  phoneEnabled: z.boolean(),
  attendanceEnabled: z.boolean(),
});

/** Details shown in the event information section. */
export const eventDetailsSchema = z
  .object({
    eventTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    durationMinutes: z.coerce.number().int().min(1).max(1440),
    eventType: z.string().trim().min(2).max(100),
    eventType_en: z.string().trim().min(2).max(100),
  })
  .strict();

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
  /**
   * Whether the club is advertising membership right now.
   *
   * Mirrored here by the admin screen when it saves the Apps Script settings,
   * so public pages can show or hide the join prompt from the club payload
   * they already fetch. Apps Script stays authoritative — the join page asks
   * it directly — but nobody pays a ~3s third-party request to find out
   * whether to render a button.
   */
  registrationOpen?: boolean;
  /** Whether visitors can see or open the team section. Defaults to visible. */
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

export function local(
  item: Content,
  key: "title" | "description" | "role" | "partnershipType",
  lang: Lang,
) {
  return (lang === "en" ? item[`${key}_en`] : item[key]) || item[key] || "";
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

/** Committee application. The sheet stores a missing portfolio or leadership answer as an empty cell. */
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
      // commitment and hours are enum answers ("full", "2to4"): the enum already validated them.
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

/**
 * A collection with nothing in it stays out of navigation and answers 404,
 * rather than being indexed as an empty page. Callers pass only loaded data;
 * an unloaded site has every list empty.
 */
export function isUnavailableSection(
  path: string,
  data: Record<ContentCollection, Content[]>,
  settings?: Pick<Settings, "teamVisible">,
) {
  // SAFETY: includes only needs the wider string type; the index below runs
  // only once includes has confirmed path is a collection.
  return (
    (path === "members" && settings?.teamVisible === false) ||
    ((collections as readonly string[]).includes(path) && !data[path as ContentCollection].length)
  );
}

/** Detail pages still open news and events links across the two kinds. */
export const kindsFor = (kind: ContentCollection): ContentCollection[] =>
  kind === "news" ? ["news", "events"] : kind === "events" ? ["events", "news"] : [kind];

/** Stable public numbering: articles oldest-first, then partners, with the board first on team. */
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

/** The item a URL names, by readable slug or by id, and the list it lives in. */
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

export function memberGender(item: Content): "male" | "female" {
  return item.gender === "female" ? "female" : "male";
}

export const contentSchema = z
  .object({
    driveImageUrls: z.array(z.string().url().max(500)).max(20).optional(),
    displayOrder: z.number().int().min(1).max(9999).optional(),
    gender: z.enum(["male", "female"]).optional(),
    title: text,
    title_en: text,
    description: z
      .string()
      .trim()
      .max(20000)
      .refine((value) => visibleContent(value).length >= 2),
    description_en: z
      .string()
      .trim()
      .max(20000)
      .refine((value) => visibleContent(value).length >= 2),
  })
  .passthrough();
