import { cn } from "@/lib/utils";
import { RegistrationAdmin } from "../RegistrationAdmin";
import { sheetLinks } from "@/lib/club/sheets";
import { MediaLibrary } from "../MediaLibrary";
import { DeleteButton } from "./DeleteButton";
import { SettingsEditor } from "./SettingsEditor";
import { AdminUsersEditor } from "./AdminUsersEditor";
import { NewsWorkspace } from "./NewsWorkspace";
import { AchievementWorkspace } from "./AchievementWorkspace";
import { FeedbackWorkspace } from "./FeedbackWorkspace";
import { ResourcesWorkspace } from "./ResourcesWorkspace";
import { ResponsesWorkspace } from "./ResponsesWorkspace";
import { ContributionsWorkspace } from "./ContributionsWorkspace";
import {
  canManageMember,
  canManageNews,
  canManageAllMembers,
  canManageEventSheets,
  isSuperAdmin,
} from "@/lib/club/admin-access";
import type { AdminSections } from "@/lib/club/admin-sections";
import { loadAdminDateOrder, sortAdminContentByDate, storeAdminDateOrder } from "./content-order";
import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useClub, clubPublicKey } from "../club-context";
import {
  signOut,
  memberSkillsKey,
  loadMemberSkills,
  loadMemberRecords,
  memberRecordsKey,
  removeContent,
  saveSettings,
  setTeamVisibility,
} from "@/lib/club/supabase";
import { loadPublic } from "@/lib/club/public-api";
import { isCollection } from "@/lib/club/page-route";
import { matchesArticleSearch, normalizeAdminSearch } from "@/lib/club/admin-search";
import {
  collections,
  labels,
  local,
  pick,
  type Content,
  type ContentCollection,
} from "@/lib/club/model";
import { BrandButton } from "@/components/club/BrandButton";
import { MemberTable } from "./MemberTable";
import { MemberImport } from "./MemberImport";
import { SkillListEditor } from "./MemberSkills";
import { hasSkill, levelLabels, skillLevels, type SkillLevel } from "@/lib/club/skills";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from "@/components/ui/select";
import {
  Plus,
  LogOut,
  Pencil,
  Users,
  CalendarDays,
  Newspaper,
  Handshake,
  Eye,
  EyeOff,
} from "lucide-react";
import { ContentEditor } from "./ContentEditor";

export function AdminWorkspace({
  role,
  user,
  sections,
}: {
  role: string;
  user: User;
  sections: AdminSections;
}) {
  const { lang, data, settings } = useClub();
  const ar = lang === "ar";
  const queryClient = useQueryClient();
  const { tabs, title, label, stats } = sections;
  const locale = ar ? 0 : 1;

  async function deleteContent(kind: ContentCollection, id: string) {
    await removeContent(kind, id);
    queryClient.setQueryData<Awaited<ReturnType<typeof loadPublic>>>(
      clubPublicKey,
      (old) =>
        old && { ...old, data: { ...old.data, [kind]: old.data[kind].filter((c) => c.id !== id) } },
    );
  }

  const [tab, setTab] = useState<string>(tabs[0][0]);
  const [memberSearch, setMemberSearch] = useState("");
  const [skillFilter, setSkillFilter] = useState<{ skill: string; level: SkillLevel }>({
    skill: "",
    level: "basic",
  });
  const memberSkills = useQuery({
    queryKey: memberSkillsKey,
    queryFn: loadMemberSkills,
    enabled: tab === "members",
  });
  const [eventSearch, setEventSearch] = useState("");
  const memberRecords = useQuery({
    queryKey: memberRecordsKey,
    queryFn: loadMemberRecords,
    enabled: tab === "members",
  });
  const managedMembers = data.members
    .filter((item) => canManageMember(role, item))
    .map((item) => ({ ...item, ...memberRecords.data?.[item.id] }));
  const memberItems = managedMembers
    .filter((item) =>
      [item.title, item.title_en].some((name) =>
        normalizeAdminSearch(name || "").includes(normalizeAdminSearch(memberSearch)),
      ),
    )
    .filter((item) =>
      hasSkill(memberSkills.data?.levels ?? [], item.id, skillFilter.skill, skillFilter.level),
    )
    .sort((a, b) => {
      const aBoard = Boolean(a.isFounder || a.committee === "administrative");
      const bBoard = Boolean(b.isFounder || b.committee === "administrative");
      if (aBoard !== bBoard) return aBoard ? -1 : 1;
      return aBoard ? (a.displayOrder ?? 10000) - (b.displayOrder ?? 10000) : 0;
    });
  const [byDate, setByDate] = useState(false);
  useEffect(() => {
    setByDate(loadAdminDateOrder().events);
  }, []);
  const eventItems = sortAdminContentByDate(data.events, byDate).filter((item) =>
    matchesArticleSearch(item, eventSearch),
  );

  const activeCollection = isCollection(tab) ? tab : null;

  const [editing, setEditing] = useState<Content | null | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const confirmDiscard = () =>
    !dirty ||
    window.confirm(
      ar
        ? "لديك تعديلات غير محفوظة. تجاهل التعديلات والمتابعة؟"
        : "You have unsaved changes. Discard them and continue?",
    );
  const [notice, setNotice] = useState("");
  const [teamVisibilityBusy, setTeamVisibilityBusy] = useState(false);
  const teamVisible = settings.teamVisible !== false;
  const adminLoadError = useCallback(
    () =>
      setNotice(
        ar
          ? "تعذر تحميل بيانات الإدارة. تحقق من إعداد Supabase."
          : "Could not load admin data. Check Supabase setup.",
      ),
    [ar],
  );

  async function run(action: () => Promise<void>) {
    setNotice("");

    try {
      await action();
      setNotice(ar ? "تم الحفظ بنجاح." : "Saved successfully.");
    } catch {
      setNotice(
        ar
          ? "لم يتم الحفظ. تحقق من الاتصال والصلاحيات وحاول مجددًا."
          : "Changes were not saved. Check your connection and access, then try again.",
      );
    }
  }

  return (
    <div className="club-admin-workspace">
      <div className="club-admin-banner mb-5 flex flex-wrap items-center justify-between gap-4 rounded-[2rem] bg-brand-gradient p-6 text-white sm:p-8">
        <div>
          <h1 className="text-3xl font-black">{title[locale]}</h1>
          <p className="mt-2 break-all text-sm text-white/85">
            {user.email} · {label[locale]}
          </p>
        </div>
        <BrandButton
          variant="outline"
          className="border-white/30 bg-white/15 text-white hover:bg-white/25 hover:text-white"
          onClick={() => {
            if (!confirmDiscard()) return;
            void signOut();
          }}
        >
          <LogOut size={18} />
          {ar ? "خروج" : "Sign out"}
        </BrandButton>
      </div>
      <div className="club-admin-stats mb-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {[
          {
            key: "members" as const,
            count: data.members.length,
            label: ar ? "أعضاء الفريق" : "Team members",
            Icon: Users,
          },
          {
            key: "events" as const,
            count: data.events.length,
            label: ar ? "الفعاليات" : "Events",
            Icon: CalendarDays,
          },
          {
            key: "news" as const,
            count: data.news.length,
            label: ar ? "الأخبار" : "News",
            Icon: Newspaper,
          },
          {
            key: "partners" as const,
            count: data.partners.length,
            label: ar ? "الشراكات" : "Partners",
            Icon: Handshake,
          },
        ]
          .filter((item) => stats.includes(item.key))
          .map(({ count, label, Icon }) => (
            <div key={label} className="rounded-3xl border border-border bg-card p-5 sm:p-6">
              <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary text-primary">
                <Icon size={21} />
              </span>
              <strong className="block text-3xl font-black text-primary">{count}</strong>
              <span className="mt-1 block text-sm text-muted-foreground">{label}</span>
            </div>
          ))}
      </div>
      <nav
        aria-label={ar ? "أقسام الإدارة" : "Administration sections"}
        className="club-admin-nav mb-5 flex flex-wrap gap-2"
      >
        {tabs.map(([key, names]) => (
          <BrandButton
            key={key}
            size="sm"
            variant={tab === key ? "primary" : "outline"}
            aria-pressed={tab === key}
            onClick={() => {
              if (!confirmDiscard()) return;
              setTab(key);
              setEditing(undefined);
              setDirty(false);
              setNotice("");
            }}
          >
            {names[locale]}
          </BrandButton>
        ))}
      </nav>
      <div className="club-admin-content rounded-[2rem] border border-border bg-card p-4 sm:p-6">
        {activeCollection === "events" && (
          <a
            href={sheetLinks.join}
            target="_blank"
            rel="noopener noreferrer"
            className="club-action mb-5 inline-flex min-h-11 items-center rounded-xl border border-border px-5 py-3 font-bold text-primary underline"
          >
            {ar ? "فتح شيت نتائج تسجيل الفعاليات" : "Open event registration results sheet"}
          </a>
        )}
        {activeCollection === "events" && (
          <section
            aria-label={ar ? "ترتيب الفعاليات" : "Event ordering"}
            className="mb-6 rounded-2xl border border-border bg-card p-5"
          >
            <h2 className="mb-3 font-bold">
              {ar ? "ترتيب الفعاليات في لوحة الإدارة" : "Event ordering in the admin panel"}
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <BrandButton
                variant={byDate ? "primary" : "outline"}
                className={cn("w-full sm:w-auto", byDate && "border-2 border-transparent")}
                type="button"
                role="switch"
                aria-checked={byDate}
                onClick={() => {
                  const enabled = !byDate;
                  setByDate(enabled);
                  storeAdminDateOrder("events", enabled);
                }}
              >
                {ar ? "الترتيب حسب موعد الفعالية" : "Sort by event date"}
                <span className="min-w-16 rounded-full bg-background/20 px-2 py-0.5 text-center text-xs">
                  {byDate ? (ar ? "مفعّل" : "On") : ar ? "متوقف" : "Off"}
                </span>
              </BrandButton>
              {data.events.some((item) => !item.createdAt) && (
                <p role="status" className="text-sm text-muted-foreground">
                  {ar
                    ? "يلزم تحديث قاعدة البيانات لحفظ تاريخ الإضافة؛ يُستخدم آخر تعديل مؤقتًا."
                    : "Apply the database migration to track creation dates; using last update temporarily."}
                </p>
              )}
              <span className="min-h-5 basis-full text-sm text-muted-foreground sm:min-w-48 sm:basis-auto">
                {byDate
                  ? ar
                    ? "موعد الفعالية: الأحدث أولًا"
                    : "Event date: newest first"
                  : ar
                    ? "تاريخ الإضافة: الأحدث أولًا"
                    : "Date added: newest first"}
              </span>
            </div>
          </section>
        )}

        {notice && (
          <p role="status" className="mb-6 rounded-2xl bg-brand-gradient-soft p-4">
            {notice}
          </p>
        )}
        {tab === "media" && <MediaLibrary />}
        {tab === "resources" && <ResourcesWorkspace ar={ar} onDirtyChange={setDirty} />}
        {tab === "responses" && <ResponsesWorkspace ar={ar} role={role} />}
        {tab === "achievements" && <AchievementWorkspace role={role} ar={ar} />}
        {tab === "dashboard" && (
          <div className="py-4">
            <h2 className="text-2xl font-black">
              {ar ? "أهلًا بفريق النادي" : "Welcome to your workspace"}
            </h2>
            <p className="mt-2 text-muted-foreground">
              {ar
                ? "محتوى منظّم، وتجربة أفضل لمجتمعنا."
                : "Keep your content organized and your community informed."}
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {collections
                .filter((kind) => tabs.some(([key]) => key === kind))
                .map((kind) => (
                  <button
                    key={kind}
                    className="rounded-2xl border border-border bg-background p-5 text-start"
                    onClick={() => setTab(kind)}
                  >
                    <strong className="block text-lg">{labels[kind][ar ? 0 : 1]}</strong>
                    <span className="mt-2 block text-sm text-muted-foreground">
                      {ar ? "عرض المحتوى وإدارته" : "Browse and manage content"}
                    </span>
                  </button>
                ))}
            </div>
            <p className="mt-3 text-muted-foreground">
              {ar
                ? "اختر أحد الأقسام أعلاه لإدارة محتوى النادي."
                : "Choose a section above to manage club content."}
            </p>
          </div>
        )}
        {activeCollection === "news" && canManageNews(role) && <NewsWorkspace />}
        {activeCollection &&
          activeCollection !== "news" &&
          (editing !== undefined ? (
            activeCollection === "members" && editing && !memberRecords.data ? (
              <p role={memberRecords.error ? "alert" : "status"}>
                {memberRecords.error
                  ? ar
                    ? "تعذّر تحميل سجل العضو. أعد تحميل الصفحة."
                    : "Could not load the member record. Reload the page."
                  : ar
                    ? "جارٍ التحميل…"
                    : "Loading…"}
              </p>
            ) : (
              <ContentEditor
                manageEventSheets={canManageEventSheets(role)}
                memberRole={role}
                key={tab + (editing?.id || "new")}
                kind={activeCollection}
                item={
                  activeCollection === "members" && editing
                    ? { ...editing, ...memberRecords.data?.[editing.id] }
                    : editing
                }
                onDirtyChange={setDirty}
                onCancel={() => {
                  setEditing(undefined);
                  setDirty(false);
                }}
                onSaved={() => {
                  setEditing(undefined);
                  setDirty(false);
                  setNotice(ar ? "تم نشر المحتوى." : "Content published.");
                }}
              />
            )
          ) : (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-black">{labels[activeCollection][ar ? 0 : 1]}</h2>
                <div className="flex flex-wrap gap-2">
                  {activeCollection === "members" && canManageAllMembers(role) && (
                    <BrandButton
                      size="sm"
                      variant={teamVisible ? "outline" : "primary"}
                      disabled={teamVisibilityBusy}
                      aria-pressed={teamVisible}
                      onClick={() => {
                        const nextVisible = !teamVisible;
                        setTeamVisibilityBusy(true);
                        void run(async () => {
                          try {
                            await setTeamVisibility(nextVisible);
                            queryClient.setQueryData<Awaited<ReturnType<typeof loadPublic>>>(
                              clubPublicKey,
                              (old) =>
                                old && {
                                  ...old,
                                  settings: { ...settings, teamVisible: nextVisible },
                                },
                            );
                          } finally {
                            setTeamVisibilityBusy(false);
                          }
                        });
                      }}
                    >
                      {teamVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                      {teamVisible
                        ? ar
                          ? "إخفاء تبويبة الفريق"
                          : "Hide team tab"
                        : ar
                          ? "إظهار تبويبة الفريق"
                          : "Show team tab"}
                    </BrandButton>
                  )}
                  <BrandButton
                    size="sm"
                    onClick={() => {
                      if (!confirmDiscard()) return;
                      setEditing(null);
                      setDirty(false);
                    }}
                  >
                    <Plus size={18} />
                    {ar ? "إضافة جديد" : "Add new"}
                  </BrandButton>
                </div>
              </div>
              {activeCollection === "members" && (
                <label className="mb-6 block">
                  <span className="mb-2 block text-sm font-bold">
                    {ar ? "البحث باسم العضو" : "Search members by name"}
                  </span>
                  <Input
                    type="search"
                    value={memberSearch}
                    onChange={(event) => setMemberSearch(event.target.value)}
                    placeholder={
                      ar ? "اكتب الاسم بالعربية أو الإنجليزية" : "Enter an Arabic or English name"
                    }
                  />
                  {memberItems.length === 0 && managedMembers.length > 0 && (
                    <p role="status" className="mt-2 text-sm text-muted-foreground">
                      {ar ? "لا يوجد أعضاء بهذا البحث." : "No members match this search."}
                    </p>
                  )}
                </label>
              )}
              {activeCollection === "members" && (
                <div className="mb-6 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-bold">
                    <span className="mb-2 block">{ar ? "المهارة" : "Skill"}</span>
                    <Select
                      dir={ar ? "rtl" : "ltr"}
                      value={skillFilter.skill || "any"}
                      onValueChange={(skill) =>
                        setSkillFilter((current) => ({
                          ...current,
                          skill: skill === "any" ? "" : skill,
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent dir={ar ? "rtl" : "ltr"}>
                        <SelectGroup>
                          <SelectItem value="any">{ar ? "كل المهارات" : "Any skill"}</SelectItem>
                          {memberSkills.data?.skills.map((skill) => (
                            <SelectItem key={skill.id} value={skill.id}>
                              {pick(ar ? "ar" : "en", skill.name, skill.name_en)}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </label>
                  <label className="block text-sm font-bold">
                    <span className="mb-2 block">{ar ? "أدنى مستوى" : "Minimum level"}</span>
                    <Select
                      dir={ar ? "rtl" : "ltr"}
                      value={skillFilter.level}
                      onValueChange={(level) =>
                        setSkillFilter((current) => ({ ...current, level: level as SkillLevel }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent dir={ar ? "rtl" : "ltr"}>
                        <SelectGroup>
                          {skillLevels.map((level) => (
                            <SelectItem key={level} value={level}>
                              {levelLabels[level][ar ? 0 : 1]}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </label>
                </div>
              )}
              {activeCollection === "members" && canManageAllMembers(role) && (
                <SkillListEditor ar={ar} />
              )}
              {activeCollection === "members" && <MemberImport ar={ar} role={role} />}
              {activeCollection === "events" && (
                <label className="mb-6 block">
                  <span className="mb-2 block text-sm font-bold">
                    {ar ? "البحث في الفعاليات" : "Search events"}
                  </span>
                  <Input
                    type="search"
                    value={eventSearch}
                    onChange={(event) => setEventSearch(event.target.value)}
                    placeholder={
                      ar
                        ? "ابحث بالعنوان أو الوصف أو التاريخ"
                        : "Search by title, description, or date"
                    }
                  />
                  {eventItems.length === 0 && data[activeCollection].length > 0 && (
                    <p role="status" className="mt-2 text-sm text-muted-foreground">
                      {ar ? "لا توجد نتائج مطابقة للبحث." : "No items match your search."}
                    </p>
                  )}
                </label>
              )}
              {activeCollection === "members" ? (
                <MemberTable
                  ar={ar}
                  members={memberItems}
                  canDelete={isSuperAdmin(role)}
                  onEdit={setEditing}
                  onDelete={(id) => run(() => deleteContent("members", id))}
                />
              ) : (
                <div className="space-y-3">
                  {data[activeCollection].length === 0 && (
                    <p>{ar ? "لا توجد عناصر بعد." : "No items yet."}</p>
                  )}
                  {(activeCollection === "events" ? eventItems : data[activeCollection]).map(
                    (item) => (
                      <article
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted/50 px-5 py-4"
                      >
                        <div>
                          <h3 className="break-words font-extrabold">
                            {local(item, "title", lang)}
                          </h3>
                          {item.date && (
                            <p className="mt-1 text-xs text-muted-foreground">{item.date}</p>
                          )}
                          <p className="mt-1 text-xs text-muted-foreground">
                            {ar ? "آخر تعديل بواسطة" : "Last edited by"}: {item.updatedBy || "—"}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <BrandButton variant="outline" size="sm" onClick={() => setEditing(item)}>
                            <Pencil size={16} />
                            {ar ? "تعديل" : "Edit"}
                          </BrandButton>
                          <DeleteButton
                            label={local(item, "title", lang)}
                            onDelete={() => run(() => deleteContent(activeCollection, item.id))}
                          />
                        </div>
                      </article>
                    ),
                  )}
                </div>
              )}
            </>
          ))}
        {tab === "feedback" && <FeedbackWorkspace ar={ar} />}
        {tab === "contributions" && <ContributionsWorkspace ar={ar} />}
        {tab === "joinRequests" && <RegistrationAdmin canEdit={isSuperAdmin(role)} />}
        {tab === "contactMessages" && (
          <section className="rounded-3xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-2xl font-bold">{ar ? "رسائل التواصل" : "Contact messages"}</h2>
            <p>
              {ar
                ? "الرسائل الجديدة تُحفظ في Google Sheets فقط."
                : "New messages are stored only in Google Sheets."}
            </p>
            <a
              href={sheetLinks.contact}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-primary underline"
            >
              {ar ? "فتح شيت رسائل التواصل" : "Open contact spreadsheet"}
            </a>
          </section>
        )}
        {tab === "settings" && isSuperAdmin(role) && (
          <SettingsEditor
            key={tab}
            initial={settings}
            onDirtyChange={setDirty}
            onSave={(value) => run(() => saveSettings(value))}
          />
        )}
        {tab === "admins" && isSuperAdmin(role) && (
          <AdminUsersEditor
            ar={ar}
            currentUserId={user.id}
            onLoadError={adminLoadError}
            run={run}
          />
        )}
      </div>
    </div>
  );
}
