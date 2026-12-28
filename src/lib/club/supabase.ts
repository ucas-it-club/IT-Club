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
  blankPairsToNull,
  contentSchema,
  type Content,
  type ContentCollection,
  type EventPerson,
  type Settings,
} from "./model";
import { loginEmail } from "./admin-access";
import type { Feedback, FeedbackStatus } from "./feedback";
import type { MemberSkill, MemberSkillsSave, Skill } from "./skills";
import type { ImportState, MemberPatch } from "./member-update";
import type { ImportMember } from "./member-import";
import type { ResponseForm, FormResponse } from "./form-responses";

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
    ...blankPairsToNull(
      kind === "events" || kind === "news" ? articleToRow(kind, content) : toColumns(kind, content),
    ),
    ...(kind === "members" ? toColumns("memberRecord", content) : {}),
    ...(kind === "news" ? { publication_status: publicationStatus ?? "draft" } : {}),
    ...(slug === undefined ? {} : { slug }),
  };

  if (id && kind === "members") {
    delete values["committee"];
    delete values["is_founder"];
    for (const column of ["role", "role_en"] as const)
      if (content[column] === undefined) delete values[column];
  }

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
    return String(moved.data);
  }

  const table = contentTables[kind];
  const query = id
    ? supabase().from(table).update(values).eq("id", id)
    : supabase().from(table).insert(values);
  const result = await query.select("id").single();

  check(result.error);
  if (!result.data) throw new Error("The saved content was not returned");
  return String(result.data.id);
}

export type MemberPrivate = {
  whatsapp: string | null;
  shirt_size: string | null;
  equipment: string | null;
  notes: string | null;
};

export const memberPrivateKey = (id: string) => ["member-private", id] as const;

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

export async function loadMemberIdentities() {
  return (await rows("club_members", "id", "id", "student_id,email")) as {
    student_id: string | null;
    email: string | null;
  }[];
}

export async function loadImportState(superAdmin: boolean): Promise<ImportState> {
  const [members, details, history, skills, levels] = await Promise.all([
    rows(
      "club_members",
      "id",
      "id",
      "id,student_id,email,title,title_en,description,description_en,role,role_en,committee," +
        "is_founder,member_status,certificate_name_en,campus_branch,major,graduation_year," +
        "joined_on,github_url,linkedin_url,behance_url,software",
    ),
    superAdmin
      ? rows(
          "club_member_private",
          "member_id",
          "member_id",
          "member_id,whatsapp,shirt_size,equipment,notes",
        )
      : [],
    rows("club_member_history", "id", "id", "member_id,kind,committee,position,to_date"),
    rows("club_skills", "created_at", "id", "id,name,name_en"),
    rows("club_member_skills", "member_id", "skill_id", "member_id,skill_id,level"),
  ]);
  return {
    members,
    private: details,
    roles: history.filter((row) => row["kind"] === "role" && !row["to_date"]),
    skills,
    levels,
  } as unknown as ImportState;
}

export async function importMembers(members: (ImportMember | MemberPatch)[]) {
  const { error } = await supabase().rpc("club_import_members", { members });
  check(error);
}

export const memberRecordsKey = ["member-records"] as const;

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

export async function loadMemberSkills() {
  const [skills, levels, software] = await Promise.all([
    rows("club_skills", "created_at", "id", "id,name,name_en"),
    rows("club_member_skills", "member_id", "skill_id", "member_id,skill_id,level"),
    rows("club_members", "id", "id", "id,software"),
  ]);
  return {
    skills: skills.map((row) => ({
      id: String(row["id"]),
      name: String(row["name"] ?? ""),
      name_en: String(row["name_en"] ?? ""),
    })) as Skill[],
    levels: levels as unknown as MemberSkill[],
    software: Object.fromEntries(
      software.map((row) => [String(row["id"]), String(row["software"] ?? "")]),
    ) as Record<string, string>,
  };
}

export async function saveMemberSkills(memberId: string, value: MemberSkillsSave) {
  const { error } = await supabase().rpc("club_save_member_skills", {
    target_member: memberId,
    member_software: value.software,
    member_skills: value.skills,
  });
  check(error);
}

export async function saveSkill(skill: Omit<Skill, "id"> & { id?: string | undefined }) {
  const row = blankPairsToNull({ name: skill.name, name_en: skill.name_en });
  const { error } = skill.id
    ? await supabase().from("club_skills").update(row).eq("id", skill.id)
    : await supabase().from("club_skills").insert(row);
  check(error);
}

export async function deleteSkill(id: string) {
  const { error } = await supabase().from("club_skills").delete().eq("id", id);
  check(error);
}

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
}

const contributionFields =
  "id,event_id,member_id,role,name,name_en,bio,bio_en,linkedin_url,github_url,details,hours,proof_url,approved_by,show_on_event_page,display_order";

function contribution(row: Row): EventPerson & { eventId: string } {
  const text = (key: string) => (typeof row[key] === "string" ? String(row[key]) : undefined);
  return {
    id: text("id"),
    eventId: String(row["event_id"]),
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

export async function loadContributions() {
  return (await rows("club_event_people", "event_id", "id", contributionFields)).map(contribution);
}

export async function saveEventPartners(eventId: string, partnerIds: string[]) {
  const { error } = await supabase().rpc("club_save_event_partners", {
    target_event: eventId,
    partner_ids: partnerIds,
  });

  check(error);
}

export async function removeContent(kind: ContentCollection, id: string) {
  const { error } = await supabase()
    .from(contentTables[kind])
    .delete()
    .eq("id", id)
    .select("id")
    .single();

  check(error);
}

export async function saveSettings(data: Settings) {
  const { error } = await supabase()
    .from("club_settings")
    .upsert({ id: "public", ...toColumns("settings", data) });
  check(error);
}

export async function setTeamVisibility(visible: boolean) {
  const result = await supabase().rpc("club_set_team_visibility", { is_visible: visible });
  check(result.error);
  if (result.data !== visible) throw new Error("The saved team visibility was not returned");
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

export type AdminRow = { id: string; name: string; email: string; role: string };

export async function loadAdmins() {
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
}

export async function removeAdmin(id: string) {
  const { data, error } = await supabase().functions.invoke("media-accounts", {
    body: { action: "delete", id },
  });
  check(error);
  if (!data?.deleted || data.id !== id) throw new Error(data?.error || "Account deletion failed");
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
}

export async function deleteMedia(id: string) {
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
}

export async function loadNewFeedbackCount() {
  const { count, error } = await supabase()
    .from("club_feedback")
    .select("id", { head: true, count: "exact" })
    .eq("status", "new");
  check(error);
  return count ?? 0;
}

export async function loadResponseForms(): Promise<ResponseForm[]> {
  const { data, error } = await supabase()
    .from("club_forms")
    .select(
      "id,kind,title,title_en,questions:club_form_questions(id,position,kind,label,label_en,options)",
    )
    .order("created_at", { ascending: false });
  check(error);
  type Placed = ResponseForm & { questions: { position: number }[] };
  return ((data || []) as Placed[]).map((form) => ({
    ...form,
    questions: [...form.questions].sort((a, b) => a.position - b.position),
  }));
}

const joinFormId = "60000000-0000-4000-8000-000000000000";

export async function loadJoinStatus() {
  const [form, responses] = await Promise.all([
    supabase().from("club_forms").select("max_responses").eq("id", joinFormId).single(),
    supabase()
      .from("club_form_responses")
      .select("id", { head: true, count: "exact" })
      .eq("form_id", joinFormId),
  ]);
  check(form.error);
  check(responses.error);
  return { limit: form.data!.max_responses as number | null, count: responses.count ?? 0 };
}

export async function saveRegistrationOpen(open: boolean) {
  const { error } = await supabase()
    .from("club_settings")
    .update({ registration_open: open })
    .eq("id", "public")
    .select("id")
    .single();
  check(error);
}

export async function saveJoinLimit(limit: number) {
  const { error } = await supabase()
    .from("club_forms")
    .update({ max_responses: limit })
    .eq("id", joinFormId)
    .select("id")
    .single();
  check(error);
}

export async function loadJoinApplications(offset: number, limit: number) {
  const { data, error, count } = await supabase()
    .from("club_form_responses")
    .select("submittedAt:created_at", { count: "exact" })
    .eq("form_id", joinFormId)
    .order("created_at", { ascending: false })
    .order("id")
    .range(offset, offset + limit - 1);
  check(error);
  return { applications: (data || []) as { submittedAt: string }[], total: count ?? 0 };
}

export async function loadFormResponses(formId: string) {
  const result: FormResponse[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase()
      .from("club_form_responses")
      .select("id,answers,created_at,status,is_read")
      .eq("form_id", formId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + 499);
    check(error);
    result.push(...((data || []) as FormResponse[]));
    if (!data || data.length < 500) return result;
  }
}

export async function updateResponses(
  ids: string[],
  change: Partial<Pick<FormResponse, "status" | "is_read">>,
) {
  for (let start = 0; start < ids.length; start += 100) {
    const part = ids.slice(start, start + 100);
    const { data, error } = await supabase()
      .from("club_form_responses")
      .update(change)
      .in("id", part)
      .select("id");
    check(error);
    if (data?.length !== part.length)
      throw new Error("Some responses were not updated. Check access and retry.");
  }
}

export async function loadFeedback() {
  const { data, error } = await supabase()
    .from("club_feedback")
    .select("id,kind,message,name,contact,page,lang,theme,device,status,issue_url,created_at")
    .order("created_at", { ascending: false });
  check(error);
  return (data || []) as Feedback[];
}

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

export async function markFeedbackSeen(ids: string[]) {
  if (!ids.length) return;
  const { error } = await supabase()
    .from("club_feedback")
    .update({ status: "seen" })
    .in("id", ids)
    .eq("status", "new");
  check(error);
}
