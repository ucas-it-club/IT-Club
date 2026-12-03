import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import {
  url,
  key,
  configured,
  SetupRequiredError,
  articleFields,
  articleFromRow,
  articleToRow,
  columnList,
  fromColumns,
  toColumns,
} from "./public-api";
import { prepareImage } from "./images";
import {
  contentSchema,
  type Content,
  type ContentCollection,
  type EventPerson,
  type Settings,
} from "./model";
import { loginEmail } from "./admin-access";
import type { Feedback, FeedbackStatus } from "./feedback";
import type { MemberSkill, MemberSkillsSave, Skill } from "./skills";
import type { ImportMember } from "./member-import";

export { url, key, configured, SetupRequiredError } from "./public-api";

let client: SupabaseClient | undefined;

export function supabase() {
  if (!configured) throw new Error("Supabase is not configured");
  client ??= createClient(url, key, {
    auth: {
      persistSession: typeof window !== "undefined",
      autoRefreshToken: typeof window !== "undefined",
      detectSessionInUrl: false,
    },
  });

  return client;
}

function check(error: { message: string; code?: string | undefined } | null) {
  if (!error) return;

  if (["PGRST205", "42P01", "PGRST202"].includes(error.code || "")) throw new SetupRequiredError();
  throw new Error(error.message);
}

export const changed = () => window.dispatchEvent(new Event("club-data-changed"));

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

type Row = Record<string, JsonValue>;

const contentTables: Record<ContentCollection, string> = {
  members: "club_members",
  events: "club_events",
  news: "club_news",
  partners: "club_partners",
};

async function rows(table: string, order = "id", tie = "id", fields = "*") {
  const result: Row[] = [];

  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase()
      .from(table)
      .select<string, Row>(fields)
      .order(order, { ascending: false })
      .order(tie)
      .range(offset, offset + 499);

    check(error);
    result.push(...(data || []));

    if (!data || data.length < 500) break;
  }

  return result;
}

/** Poll only visible tabs; mutations refresh immediately without Realtime setup. */
export function watchQuery<T>(
  load: () => Promise<T>,
  next: (value: T) => void,
  fail: (error: Error) => void,
  interval = 60000,
) {
  let active = true,
    running = false,
    again = false;

  async function refresh() {
    if (!active) return;

    if (running) {
      again = true;

      return;
    }

    running = true;

    try {
      const value = await load();

      if (active) next(value);
    } catch (error) {
      if (active) fail(error instanceof Error ? error : new Error("Request failed"));
    } finally {
      running = false;

      if (again) {
        again = false;
        void refresh();
      }
    }
  }

  const visible = () => {
    if (document.visibilityState === "visible") void refresh();
  };

  const changedHandler = () => void refresh();
  void refresh();
  const timer = window.setInterval(visible, interval);
  window.addEventListener("club-data-changed", changedHandler);
  document.addEventListener("visibilitychange", visible);

  return () => {
    active = false;
    window.clearInterval(timer);
    window.removeEventListener("club-data-changed", changedHandler);
    document.removeEventListener("visibilitychange", visible);
  };
}

/**
 * `slug` is the item's URL name: a string sets it, null asks the database to
 * generate one from title_en, and undefined leaves the column alone.
 */
export async function saveContent(
  kind: ContentCollection,
  value: Omit<Content, "id">,
  id?: string,
  originalKind: ContentCollection = kind,
  slug?: string | null,
) {
  if (kind !== originalKind && ![kind, originalKind].every((x) => x === "events" || x === "news")) {
    throw new Error("Invalid content type change");
  }
  const { publicationStatus, ...content } = value;
  contentSchema.parse(content);

  const values: Record<string, unknown> = {
    ...(kind === "events" || kind === "news"
      ? articleToRow(kind, content)
      : toColumns(kind, content)),
    // The editor shows the member record only once loadMemberRecords has filled it in.
    ...(kind === "members" ? toColumns("memberRecord", content) : {}),
    ...(kind === "news" ? { publication_status: publicationStatus ?? "draft" } : {}),
    ...(slug === undefined ? {} : { slug }),
  };

  if (id && kind !== originalKind) {
    const moved = await supabase().rpc("club_move_article", {
      source_kind: originalKind,
      target_kind: kind,
      article_id: id,
      new_data: values,
      new_slug: slug ?? null,
    });
    check(moved.error);
    if (!moved.data) throw new Error("The moved article was not returned");
    changed();
    return String(moved.data);
  }

  const table = contentTables[kind];
  const query = id
    ? supabase().from(table).update(values).eq("id", id)
    : supabase().from(table).insert(values);
  const result = await query.select("id").single();

  check(result.error);
  if (!result.data) throw new Error("The saved content was not returned");
  changed();
  return String(result.data.id);
}

/** A member's private details (issue #96). The database lets only super admins read or write them. */
export type MemberPrivate = {
  whatsapp: string | null;
  shirt_size: string | null;
  equipment: string | null;
  notes: string | null;
};

export const memberPrivateKey = (id: string) => ["member-private", id] as const;

/** The private details as the form sent them, or null when the fields were not shown. */
export function memberPrivateFromForm(values: Record<string, string>): MemberPrivate | null {
  if (!("whatsapp" in values)) return null;
  const text = (key: string) => values[key]?.trim() || null;
  const size = values["shirt_size"];
  return {
    whatsapp: text("whatsapp"),
    shirt_size: size && size !== "none" ? size : null,
    equipment: text("equipment"),
    notes: text("notes"),
  };
}

export async function loadMemberPrivate(memberId: string): Promise<MemberPrivate> {
  const { data, error } = await supabase()
    .from("club_member_private")
    .select("whatsapp,shirt_size,equipment,notes")
    .eq("member_id", memberId)
    .maybeSingle();
  check(error);
  return data ?? { whatsapp: null, shirt_size: null, equipment: null, notes: null };
}

export async function saveMemberPrivate(memberId: string, details: MemberPrivate) {
  const { error } = await supabase()
    .from("club_member_private")
    .upsert({ member_id: memberId, ...details, updated_at: new Date().toISOString() });
  check(error);
}

/** Every member's student ID and email, read with the admin session, for import duplicate checks (issue #55). */
export async function loadMemberIdentities() {
  return (await rows("club_members", "id", "id", "student_id,email")) as {
    student_id: string | null;
    email: string | null;
  }[];
}

/** Saves imported members in one transaction: all or none (issue #55). */
export async function importMembers(members: ImportMember[]) {
  const { error } = await supabase().rpc("club_import_members", { members });
  check(error);
  changed();
}

export const memberRecordsKey = ["member-records"] as const;

/** Every member's record (issue #96) by id, read with the admin session; visitors cannot read it. */
export async function loadMemberRecords(): Promise<Record<string, Partial<Content>>> {
  const fields = `id,${columnList("memberRecord")}`;
  return Object.fromEntries(
    (await rows("club_members", "id", "id", fields)).map((row) => [
      String(row["id"]),
      fromColumns("memberRecord", row) as Partial<Content>,
    ]),
  );
}

export const memberSkillsKey = ["member-skills"] as const;

/** The skill list, every level and every member's software, read with the admin session (issue #98). */
export async function loadMemberSkills() {
  const [skills, levels, software] = await Promise.all([
    rows("club_skills", "created_at", "id", "id,name,name_en"),
    rows("club_member_skills", "member_id", "skill_id", "member_id,skill_id,level"),
    rows("club_members", "id", "id", "id,software"),
  ]);
  return {
    skills: skills as unknown as Skill[],
    levels: levels as unknown as MemberSkill[],
    software: Object.fromEntries(
      software.map((row) => [String(row["id"]), String(row["software"] ?? "")]),
    ) as Record<string, string>,
  };
}

/** Replaces a member's software and skill levels in one transaction. */
export async function saveMemberSkills(memberId: string, value: MemberSkillsSave) {
  const { error } = await supabase().rpc("club_save_member_skills", {
    target_member: memberId,
    member_software: value.software,
    member_skills: value.skills,
  });
  check(error);
}

export async function saveSkill(skill: Omit<Skill, "id"> & { id?: string | undefined }) {
  const { error } = skill.id
    ? await supabase()
        .from("club_skills")
        .update({ name: skill.name, name_en: skill.name_en })
        .eq("id", skill.id)
    : await supabase().from("club_skills").insert({ name: skill.name, name_en: skill.name_en });
  check(error);
}

export async function deleteSkill(id: string) {
  const { error } = await supabase().from("club_skills").delete().eq("id", id);
  check(error);
}

/**
 * Replaces an event's Contributions; list order is display order. Send the full list
 * from loadEventContributions: rows left out are deleted.
 */
export async function saveEventPeople(eventId: string, people: EventPerson[]) {
  const { error } = await supabase().rpc("club_save_event_people", {
    target_event: eventId,
    people: people.map((person) => ({
      id: person.id ?? null,
      role: person.role,
      member_id: person.memberId ?? null,
      name: person.name ?? null,
      name_en: person.name_en ?? null,
      bio: person.bio ?? null,
      bio_en: person.bio_en ?? null,
      linkedin_url: person.linkedinUrl ?? null,
      github_url: person.githubUrl ?? null,
      details: person.details ?? null,
      hours: person.hours ?? null,
      proof_url: person.proofUrl ?? null,
      show_on_event_page: person.showOnEventPage ?? null,
    })),
  });

  check(error);
  changed();
}

const contributionFields =
  "id,event_id,member_id,role,name,name_en,bio,bio_en,linkedin_url,github_url,details,hours,proof_url,approved_by,show_on_event_page,display_order";

function contribution(row: Row): EventPerson & { eventId: string } {
  const text = (key: string) => (typeof row[key] === "string" ? String(row[key]) : undefined);
  return {
    id: text("id"),
    eventId: String(row["event_id"]),
    // SAFETY: the table's role check allows only EventPerson roles.
    role: row["role"] as EventPerson["role"],
    memberId: text("member_id"),
    name: text("name"),
    name_en: text("name_en"),
    bio: text("bio"),
    bio_en: text("bio_en"),
    linkedinUrl: text("linkedin_url"),
    githubUrl: text("github_url"),
    details: text("details"),
    hours: row["hours"] == null ? undefined : Number(row["hours"]),
    proofUrl: text("proof_url"),
    approvedBy: text("approved_by"),
    showOnEventPage: row["show_on_event_page"] === true,
  };
}

/** One event's Contributions, hidden ones included, in display order. Event managers only. */
export async function loadEventContributions(eventId: string): Promise<EventPerson[]> {
  const { data, error } = await supabase()
    .from("club_event_people")
    .select<string, Row>(contributionFields)
    .eq("event_id", eventId)
    .order("display_order");
  check(error);
  return (data || []).map((row) => {
    const { eventId: _eventId, ...person } = contribution(row);
    return person;
  });
}

/** Every event's Contributions, for the per-Member view. Event managers only. */
export async function loadContributions() {
  return (await rows("club_event_people", "event_id", "id", contributionFields)).map(contribution);
}

/** Replaces an event's partners with these club_partners ids. */
export async function saveEventPartners(eventId: string, partnerIds: string[]) {
  const { error } = await supabase().rpc("club_save_event_partners", {
    target_event: eventId,
    partner_ids: partnerIds,
  });

  check(error);
  changed();
}

export async function removeContent(kind: ContentCollection, id: string) {
  const { error } = await supabase()
    .from(contentTables[kind])
    .delete()
    .eq("id", id)
    .select("id")
    .single();

  check(error);
  changed();
}

export async function saveSettings(data: Settings) {
  // Upsert: the row only exists once settings or team visibility were first saved.
  const { error } = await supabase()
    .from("club_settings")
    .upsert({ id: "public", ...toColumns("settings", data) });
  check(error);
  changed();
}

export async function setTeamVisibility(visible: boolean) {
  const result = await supabase().rpc("club_set_team_visibility", { is_visible: visible });
  check(result.error);
  if (result.data !== visible) throw new Error("The saved team visibility was not returned");
  changed();
  return visible;
}

export function observeAuth(next: (user: User | null) => void) {
  let active = true;

  const { data } = supabase().auth.onAuthStateChange((_event, session) => {
    queueMicrotask(() => {
      if (active) next(session?.user || null);
    });
  });

  return () => {
    active = false;
    data.subscription.unsubscribe();
  };
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase().auth.signInWithPassword({
    email: loginEmail(email),
    password,
  });
  check(error);
}

export async function signOut() {
  const { error } = await supabase().auth.signOut();
  check(error);
  changed();
}

export async function loadRole(id: string) {
  const { data, error } = await supabase()
    .from("club_admins")
    .select("role")
    .eq("id", id)
    .maybeSingle();

  check(error);

  return String(data?.role || "");
}

export type InboxRow = {
  id: string;
  name?: string;
  fullName?: string;
  email: string;
  phone?: string;
  studentId?: string;
  major?: string;
  preferredCommittee?: string;
  message: string;
  status?: string;
  isRead?: boolean;
  submittedAt?: string;
};

export type AdminRow = { id: string; name: string; email: string; role: string };

export async function loadInbox() {
  // SAFETY: club_submissions.data is written by the join/contact intake pipeline, whose
  // fields (name, email, message, ...) are all plain strings; the mapped object below
  // fills every other InboxRow field explicitly, so the result matches InboxRow & { kind: string }.
  return (await rows("club_submissions", "submitted_at")).map((row) => ({
    ...(row["data"] as Record<string, string>),
    id: String(row["id"]),
    kind: String(row["kind"]),
    status: String(row["status"]),
    isRead: Boolean(row["is_read"]),
    submittedAt: String(row["submitted_at"]),
  })) as (InboxRow & { kind: string })[];
}

export async function updateSubmission(id: string, patch: { status?: string; isRead?: boolean }) {
  const { error } = await supabase()
    .from("club_submissions")
    .update(patch.status ? { status: patch.status } : { is_read: patch.isRead })
    .eq("id", id)
    .select("id")
    .single();

  check(error);
  changed();
}

export async function loadAdmins() {
  // SAFETY: club_admins rows are only ever written by saveAdmin, which always sets
  // id, name, email, and role as strings.
  return (await rows("club_admins")) as AdminRow[];
}

export async function loadNews(): Promise<Content[]> {
  const fields = `id,slug,publication_status,created_at,updated_at,${articleFields.news}`;
  return (await rows("club_news", "updated_at", "id", fields)).map((row) => ({
    ...articleFromRow("news", row),
    id: String(row["id"]),
    slug: String(row["slug"] || ""),
    publicationStatus: row["publication_status"] === "published" ? "published" : "draft",
    createdAt: String(row["created_at"]),
    updatedAt: String(row["updated_at"]),
  }));
}

export async function createAdminAccount(
  email: string,
  password: string,
  role:
    "editor" | "media_editor" | "partnerships_editor" | "communications_editor" | "events_editor",
  name: string,
) {
  const { data, error } = await supabase().functions.invoke("media-accounts", {
    body: { email, password, role, name },
  });
  check(error);
  if (!data?.created) throw new Error(data?.error || "Account creation failed");
  changed();
}

export async function saveAdmin(
  id: string,
  name: string,
  email: string,
  role:
    | "editor"
    | "media_editor"
    | "partnerships_editor"
    | "communications_editor"
    | "events_editor" = "editor",
) {
  const { error } = await supabase().from("club_admins").upsert({ id, name, email, role });

  check(error);
  changed();
}

export async function removeAdmin(id: string) {
  const { data, error } = await supabase().functions.invoke("media-accounts", {
    body: { action: "delete", id },
  });
  check(error);
  if (!data?.deleted || data.id !== id) throw new Error(data?.error || "Account deletion failed");
  changed();
}

export type MediaAsset = {
  id: string;
  name: string;
  path: string;
  url: string;
  size: number;
  mime: string;
  deleting: boolean;
  usedBy: string[];
};

export async function loadMedia(): Promise<MediaAsset[]> {
  const { data: auth, error: authError } = await supabase().auth.getUser();
  check(authError);
  const role = auth.user ? await loadRole(auth.user.id) : "";
  const newsOnly = role === "media_editor";
  const partnersOnly = role === "partnerships_editor";
  const eventsOnly = role === "events_editor";
  const scoped = newsOnly || partnersOnly || eventsOnly || role === "communications_editor";
  const [assets, memberLinks, eventLinks, newsLinks, partnerLinks] = await Promise.all([
    rows("club_media", "created_at"),
    newsOnly || partnersOnly
      ? Promise.resolve([])
      : rows("club_member_media", "member_id", "media_id"),
    scoped && !eventsOnly ? Promise.resolve([]) : rows("club_event_media", "event_id", "media_id"),
    partnersOnly || eventsOnly
      ? Promise.resolve([])
      : rows("club_news_media", "news_id", "media_id"),
    newsOnly || eventsOnly
      ? Promise.resolve([])
      : rows("club_partner_media", "partner_id", "media_id"),
  ]);
  const links = [
    ...memberLinks.map((link) => ({ mediaId: link["media_id"], ownerId: link["member_id"] })),
    ...eventLinks.map((link) => ({ mediaId: link["media_id"], ownerId: link["event_id"] })),
    ...newsLinks.map((link) => ({ mediaId: link["media_id"], ownerId: link["news_id"] })),
    ...partnerLinks.map((link) => ({ mediaId: link["media_id"], ownerId: link["partner_id"] })),
  ];

  return assets.map((a) => ({
    id: String(a["id"]),
    name: String(a["name"]),
    path: String(a["path"]),
    url: supabase().storage.from("club-media").getPublicUrl(String(a["path"])).data.publicUrl,
    size: Number(a["size"]),
    mime: String(a["mime"]),
    deleting: Boolean(a["deleting"]),
    usedBy: [
      ...new Set(
        links.filter((link) => link.mediaId === a["id"]).map((link) => String(link.ownerId)),
      ),
    ],
  }));
}

export async function uploadImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5242880)
    throw new Error("Use JPG, PNG or WebP up to 5 MB");
  const { data, error } = await supabase().auth.getUser();
  check(error);

  if (!data.user) throw new Error("Sign in required");
  const image = await prepareImage(file);
  const ext = image.type === "image/jpeg" ? "jpg" : image.type === "image/png" ? "png" : "webp";
  const path = `${data.user.id}/${crypto.randomUUID()}.${ext}`;
  const bucket = supabase().storage.from("club-media");

  const upload = await bucket.upload(path, image, {
    upsert: false,
    contentType: image.type,
    cacheControl: "31536000",
  });

  check(upload.error);

  const record = await supabase()
    .from("club_media")
    .insert({
      name: file.name.slice(0, 200),
      path,
      size: image.size,
      mime: image.type,
      created_by: data.user.id,
    });

  if (record.error) {
    await bucket.remove([path]);
    check(record.error);
  }

  changed();

  return bucket.getPublicUrl(path).data.publicUrl;
}

export async function renameMedia(id: string, name: string) {
  if (!name.trim() || name.trim().length > 200) throw new Error("Invalid name");

  const { error } = await supabase()
    .from("club_media")
    .update({ name: name.trim() })
    .eq("id", id)
    .select("id")
    .single();

  check(error);
  changed();
}

export async function deleteMedia(id: string) {
  try {
    const { data, error } = await supabase().functions.invoke("delete-media", {
      body: { assetId: id },
    });
    if (error) {
      let message = error.message;
      if ("context" in error && error.context instanceof Response) {
        const detail = await error.context.json().catch(() => null);
        if (detail && typeof detail.error === "string") message = detail.error;
      }
      throw new Error(message);
    }
    if (!data?.deleted) throw new Error("The image could not be deleted. Please retry.");
  } finally {
    changed();
  }
}

/** Site Feedback, newest first; RLS returns rows only to super admins and editors. */
export async function loadFeedback() {
  const { data, error } = await supabase()
    .from("club_feedback")
    .select("id,kind,message,name,contact,page,lang,theme,device,status,issue_url,created_at")
    .order("created_at", { ascending: false });
  check(error);
  // SAFETY: the select above names exactly the Feedback columns.
  return (data || []) as Feedback[];
}

/** RLS lets only super admins and editors change status and issue_url. */
export async function updateFeedback(
  id: string,
  change: { status: FeedbackStatus; issue_url?: string | null },
) {
  const { data, error } = await supabase()
    .from("club_feedback")
    .update(change)
    .eq("id", id)
    .select("id");
  check(error);
  if (!data?.length) throw new Error("Feedback was not updated. Check access and retry.");
}

export async function deleteFeedback(id: string) {
  const { data, error } = await supabase().from("club_feedback").delete().eq("id", id).select("id");
  check(error);
  if (!data?.length) throw new Error("Feedback was not deleted. Check access and retry.");
}

/** Copied New items become Seen; Seen and Done keep their status. */
export async function markFeedbackSeen(ids: string[]) {
  if (!ids.length) return;
  const { error } = await supabase()
    .from("club_feedback")
    .update({ status: "seen" })
    .in("id", ids)
    .eq("status", "new");
  check(error);
}
