import { registrationKey, newsKey } from "@/lib/club/admin-queries";
import { DashboardLink } from "./DashboardLink";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useBlocker, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  Bell,
  CalendarDays,
  ChevronLeft,
  Handshake,
  HeartHandshake,
  Images,
  Inbox,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  Newspaper,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Trophy,
  UserRoundPlus,
  Users,
  ExternalLink,
} from "lucide-react";
import logo from "@/assets/ucas-logo.webp";
import mascot from "@/assets/club-mascot.webp";
import { useClub } from "../club-context";
import { SiteBackground } from "../SiteBackground";
import { useTheme } from "../useTheme";
import { otherLangHref, hrefOf } from "@/lib/club/paths";
import { loadNews, signOut, loadNewFeedbackCount } from "@/lib/club/supabase";
import { loadApplications, loadRegistration } from "@/lib/club/sheets";
import { normalizeAdminSearch } from "@/lib/club/admin-search";
import {
  applicationSummary,
  dateLabel,
  dayKey,
  resolvePage,
  shiftDay,
  upcoming,
  type DashboardPage,
} from "@/lib/club/dashboard";
import { collections, type Content } from "@/lib/club/model";
import { canManageMember } from "@/lib/club/admin-access";
import type { AdminSections } from "@/lib/club/admin-sections";
import { DashboardAgenda } from "./DashboardAgenda";
import { AdminNavigation } from "./AdminNavigation";
import { WeeklyChart } from "./WeeklyChart";
import "./dashboard.css";

const icons = {
  dashboard: LayoutDashboard,
  review: Inbox,
  agenda: CalendarDays,
  members: Users,
  events: CalendarDays,
  news: Newspaper,
  partners: Handshake,
  media: Images,
  achievements: Trophy,
  contributions: HeartHandshake,
  joinRequests: UserRoundPlus,
  contactMessages: Mail,
  feedback: MessageSquare,
  admins: ShieldCheck,
  settings: Settings,
  more: Menu,
  add: Plus,
  calendar: CalendarDays,
  search: Search,
  updates: Newspaper,
  account: Settings,
};
const colors: Partial<Record<DashboardPage, string>> = {
  events: "violet",
  news: "jade",
  partners: "gold",
  media: "violet",
  achievements: "gold",
  contributions: "jade",
  contactMessages: "jade",
  feedback: "violet",
};
const extra = {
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
const actions = {
  members: ["إضافة عضو", "Add member"],
  events: ["إنشاء فعالية", "Create event"],
  news: ["كتابة خبر", "Write news"],
  partners: ["إضافة شراكة", "Add partnership"],
  media: ["رفع صورة", "Upload image"],
  achievements: ["الإنجازات", "Achievements"],
  contributions: ["المساهمات", "Contributions"],
} as const;
const queue = ["joinRequests", "contactMessages", "feedback"] as const;
const groups = [
  ["", "", ["dashboard", "review", "agenda"]],
  [
    "إدارة النادي",
    "Manage club",
    ["members", "events", "news", "partners", "media", "achievements", "contributions"],
  ],
  ["الطلبات والتواصل", "Requests and contact", queue],
  ["إعدادات الإدارة", "Administration", ["admins", "settings"]],
] as const;

function Chip({ name, size = 19 }: { name: DashboardPage; size?: number }) {
  const Icon = icons[name];
  return (
    <span className={"badge " + (colors[name] ?? "sky")}>
      <Icon size={size} />
    </span>
  );
}

type Props = {
  role: string;
  user: User;
  sections: AdminSections;
  renderSection: (
    page: string,
    item: Content | null | undefined,
    onDirtyChange: (dirty: boolean) => void,
  ) => ReactNode;
};

export function AdminDashboard({ role, user, sections, renderSection }: Props) {
  const { data, lang, loading, error } = useClub();
  const ar = lang === "ar";
  const locale = ar ? 0 : 1;
  const location = useLocation();
  const navigate = useNavigate();
  const { dark, toggle } = useTheme();
  const [paused, pause] = useState(false);
  const [week, setWeek] = useState(0);
  const [term, setTerm] = useState("");
  const [dirty, setDirty] = useState(false);
  const [today, setToday] = useState(() => dayKey(new Date()));
  const heading = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [requested = "", target] = location.hash.split("/");
  const page = resolvePage(requested, sections.tabs);
  const isTab = (name: string) => sections.tabs.some(([id]) => id === name);
  const label = (name: DashboardPage) =>
    name in extra
      ? extra[name as keyof typeof extra][locale]
      : (sections.tabs.find(([id]) => id === name)?.[1][locale] ?? "");
  const available = (id: DashboardPage) => resolvePage(id, sections.tabs) === id;
  const hasInbox = available("review");
  const hasAgenda = available("agenda");
  const canReview = isTab("admins");
  const canEditNews = isTab("news");
  const general = page === "dashboard";
  const discard = useCallback(
    () =>
      !dirty ||
      window.confirm(
        ar
          ? "لديك تعديلات غير محفوظة. تجاهل التعديلات والمتابعة؟"
          : "You have unsaved changes. Discard them and continue?",
      ),
    [dirty, ar],
  );
  useBlocker({ shouldBlockFn: () => !discard(), disabled: !dirty, enableBeforeUnload: dirty });
  useEffect(() => {
    const timer = window.setInterval(() => setToday(dayKey(new Date())), 60000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    setDirty(false);
    setTerm("");
    window.scrollTo(0, 0);
    if (page === "search") search.current?.focus();
    else heading.current?.focus({ preventScroll: true });
  }, [page, target]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        e.key !== "/" ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.defaultPrevented ||
        (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      e.preventDefault();
      if (page === "search") search.current?.focus();
      else void navigate({ hash: "search", viewTransition: false });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, navigate]);

  const summary = useQuery({
    queryKey: ["dashboard-applications", user.id, today, week],
    queryFn: ({ signal }) =>
      applicationSummary(
        shiftDay(today, -week * 7),
        (offset) => loadApplications(offset, 100),
        signal,
      ),
    enabled: canReview && (general || page === "review"),
    staleTime: 60000,
    refetchInterval: 120000,
    retry: false,
    gcTime: 120000,
  });
  const registration = useQuery({
    queryKey: registrationKey,
    queryFn: loadRegistration,
    enabled: hasInbox && !canReview && (general || page === "review"),
    staleTime: 60000,
    refetchInterval: 120000,
    retry: false,
  });
  const feedback = useQuery({
    queryKey: ["club-feedback", "new-count", user.id],
    queryFn: loadNewFeedbackCount,
    enabled: isTab("feedback") && page !== "feedback",
    refetchInterval: 60000,
    retry: false,
  });
  const news = useQuery({
    queryKey: [...newsKey, user.id],
    queryFn: loadNews,
    enabled:
      canEditNews &&
      (general || page === "search" || page === "updates" || (page === "news" && !!target)),
    refetchInterval: 60000,
    retry: false,
    gcTime: 0,
  });
  const totals: Partial<Record<DashboardPage, number | undefined>> = {
    joinRequests: canReview ? summary.data?.total : registration.data?.count,
    feedback: feedback.data,
  };
  const entries = {
    ...data,
    members: data.members.filter((member) => canManageMember(role, member)),
    news: canEditNews ? (news.data ?? data.news) : data.news,
  };
  const eventCounts: Record<string, number> = {};
  for (const event of data.events)
    if (event.date) eventCounts[event.date] = (eventCounts[event.date] ?? 0) + 1;
  const recent = (["news", "events"] as const)
    .filter(isTab)
    .flatMap((kind) =>
      entries[kind].map((item) => ({ kind, item, stamp: item.updatedAt || item.createdAt || "" })),
    )
    .sort((a, b) => b.stamp.localeCompare(a.stamp));
  const next = upcoming(data.events, today);
  const readable = (item: Content) =>
    ar ? item.title || item.title_en : item.title_en || item.title;
  const username = String(
    user.user_metadata?.["full_name"] ||
      user.user_metadata?.["name"] ||
      user.email?.split("@")[0] ||
      sections.label[locale],
  );
  const brand = (
    <DashboardLink
      className="club-id"
      hash="dashboard"
      aria-label={ar ? "النادي التكنولوجي، نظرة عامة" : "UCAS IT Club, overview"}
    >
      <span className="mark">
        <img src={logo} alt="" />
      </span>
      <span>
        {ar ? "النادي التكنولوجي" : "IT Club"}
        <small dir="ltr">UCAS IT CLUB</small>
      </span>
    </DashboardLink>
  );
  const menu = groups.map(([arabic, english, keys]) => {
    const visible = keys.filter(available);
    return visible.length ? (
      <div key={english}>
        {english && <p className="navtitle">{ar ? arabic : english}</p>}
        {visible.map((id) => {
          const Icon = icons[id];
          const count = totals[id];
          return (
            <DashboardLink
              hash={id}
              key={id}
              className="navitem"
              aria-label={label(id)}
              title={label(id)}
              aria-current={
                page === id || (id === "agenda" && page === "calendar") ? "page" : undefined
              }
            >
              <Icon size={19} />
              <span>{label(id)}</span>
              {count !== undefined && count > 0 && <span className="num">{count}</span>}
            </DashboardLink>
          );
        })}
      </div>
    ) : null;
  });
  const account = (
    <DashboardLink className="account" hash="account" aria-label={label("account")}>
      <span className="avatar sky">{username.charAt(0)}</span>
      <span>
        <bdi>{username}</bdi>
        <small>{sections.label[locale]}</small>
      </span>
      <Settings size={18} />
    </DashboardLink>
  );
  const motionTitle = paused
    ? ar
      ? "تشغيل حركة الشبكة"
      : "Play grid animation"
    : ar
      ? "إيقاف حركة الشبكة"
      : "Pause grid animation";
  const site = (
    <Link to={hrefOf(lang, "")} className="textlink">
      <ExternalLink size={16} />
      {ar ? "عرض الموقع" : "View site"}
    </Link>
  );
  const titleRow = (title: string, hash: DashboardPage, link = ar ? "عرض الكل" : "View all") => (
    <div className="heading">
      <h2>{title}</h2>
      <DashboardLink hash={hash} className="textlink">
        {link}
        <ArrowLeft size={16} />
      </DashboardLink>
    </div>
  );

  const inbox = (
    <section className="glass queuebox">
      {general && titleRow(ar ? "بانتظار المتابعة" : "Follow up", "review")}
      {queue.filter(isTab).map((id) => (
        <DashboardLink key={id} hash={id} className="entry">
          <Chip name={id} />
          <span>
            <b>{label(id)}</b>
            {id === "joinRequests" && <small>{ar ? "إجمالي الطلبات" : "Total applications"}</small>}
            {id === "feedback" && <small>{ar ? "جديدة" : "New"}</small>}
          </span>
          <strong>
            {id === "contactMessages" ? <ExternalLink size={16} /> : (totals[id] ?? "—")}
          </strong>
          <ChevronLeft size={17} />
        </DashboardLink>
      ))}
      {canReview && (
        <DashboardLink hash="admins" className="ownerlink">
          <ShieldCheck size={18} />
          {ar ? "صلاحيات الإدارة" : "Admin permissions"}
          <ArrowLeft size={16} />
        </DashboardLink>
      )}
    </section>
  );
  const latest = (
    <section className="glass latestbox">
      {general && titleRow(label("updates"), "updates")}
      {recent.length === 0 && (
        <p className="empty">{ar ? "لا يوجد محتوى حتى الآن." : "No content yet."}</p>
      )}
      {recent.slice(0, general ? 3 : undefined).map(({ kind, item, stamp }) => {
        const draft = item.publicationStatus === "draft";
        const day = dayKey(stamp);
        return (
          <DashboardLink key={kind + item.id} hash={kind + "/" + item.id} className="record">
            <Chip name={kind} size={17} />
            <b>{readable(item)}</b>
            <span className="kind">
              {kind === "events" ? (ar ? "فعالية" : "Event") : ar ? "خبر" : "News"}
            </span>
            <time dateTime={stamp}>{day ? dateLabel(day, ar) : "—"}</time>
            <span className={draft ? "tag gold" : "tag jade"}>
              {draft ? (ar ? "مسودة" : "Draft") : ar ? "منشور" : "Published"}
            </span>
            <ChevronLeft size={16} />
          </DashboardLink>
        );
      })}
    </section>
  );
  const noData = loading || error;
  const status = noData ? (
    <p className="empty" role={error ? "alert" : "status"}>
      {error
        ? ar
          ? "تعذّر تحميل محتوى النادي. أعد تحميل الصفحة."
          : "Could not load club data. Reload this page."
        : ar
          ? "جارٍ تحميل المحتوى…"
          : "Loading content…"}
    </p>
  ) : null;
  const overview = (
    <>
      <div
        className="numbers glass"
        style={
          sections.stats.length < 3
            ? { gridTemplateColumns: "repeat(" + sections.stats.length + ", minmax(0,1fr))" }
            : undefined
        }
      >
        {sections.stats.map((kind) => {
          const body = (
            <>
              <Chip name={kind} size={24} />
              <span>
                <strong>{noData ? "—" : entries[kind].length}</strong>
                <small>
                  {kind === "members"
                    ? ar
                      ? "أعضاء الفريق"
                      : "Team members"
                    : kind === "news"
                      ? ar
                        ? "الأخبار"
                        : "News"
                      : label(kind)}
                </small>
              </span>
            </>
          );
          return isTab(kind) ? (
            <DashboardLink key={kind} hash={kind} className="stat">
              {body}
              <ArrowUpLeft size={17} />
            </DashboardLink>
          ) : (
            <div key={kind} className="stat">
              {body}
            </div>
          );
        })}
      </div>
      {status}
      <div
        className="summary-grid"
        style={!available("updates") ? { gridTemplateColumns: "1fr" } : undefined}
      >
        {hasAgenda && (
          <WeeklyChart
            ar={ar}
            applicationAccess={canReview}
            today={today}
            week={week}
            setWeek={setWeek}
            counts={canReview ? summary.data?.counts : noData ? undefined : eventCounts}
            failed={canReview ? summary.isError : error}
            retry={() => {
              if (canReview) void summary.refetch();
              else window.location.reload();
            }}
          />
        )}
        {hasInbox && inbox}
        {!noData && available("updates") && latest}
        {!hasInbox && (
          <section className="glass queuebox">
            <div className="heading">
              <h2>{sections.title[locale]}</h2>
            </div>
            {sections.tabs.map(([key, names]) => (
              <DashboardLink key={key} hash={key} className="entry">
                <Chip name={key} />
                <b>{names[locale]}</b>
                <ChevronLeft size={17} />
              </DashboardLink>
            ))}
          </section>
        )}
        {hasAgenda && !noData && (
          <section className="glass nextbox">
            {titleRow(label("agenda"), "agenda", ar ? "الجدول" : "Agenda")}
            <DashboardLink hash="agenda" className="strip">
              <div>
                <span>{ar ? "الأسبوع القادم" : "Next seven days"}</span>
                <strong>
                  {next.length} {ar ? "مواعيد" : next.length === 1 ? "event" : "events"}
                </strong>
                <small>
                  {dateLabel(shiftDay(today, 1), ar)} – {dateLabel(shiftDay(today, 7), ar)}
                </small>
              </div>
              <img className="dinosaur" src={mascot} alt="" />
            </DashboardLink>
            <DashboardLink hash="calendar" className="calink">
              <CalendarDays size={18} />
              {ar ? "عرض التقويم" : "View calendar"}
              <ArrowLeft size={16} />
            </DashboardLink>
          </section>
        )}
      </div>
    </>
  );
  function results() {
    const q = normalizeAdminSearch(term);
    const matches = collections
      .filter(isTab)
      .flatMap((kind) =>
        entries[kind]
          .filter((item) =>
            [item.title, item.title_en, item.date].some(
              (value) => value && normalizeAdminSearch(value).includes(q),
            ),
          )
          .map((item) => ({ kind, item })),
      );
    return (
      <section className="glass listing">
        <label className="lookup">
          <Search size={20} />
          <input
            type="search"
            ref={search}
            aria-label={label("search")}
            placeholder={ar ? "ابحث بالاسم أو العنوان أو التاريخ" : "Search by name, title or date"}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
        {status}
        {q && matches.length === 0 && !noData && (
          <p role="status" className="empty">
            {ar ? "لا توجد نتائج مطابقة." : "No matches."}
          </p>
        )}
        {q &&
          matches.map(({ kind, item }) => (
            <DashboardLink key={kind + item.id} hash={kind + "/" + item.id} className="entry">
              <Chip name={kind} />
              <span>
                <b>{readable(item)}</b>
                <small>{label(kind)}</small>
              </span>
              <ChevronLeft size={16} />
            </DashboardLink>
          ))}
      </section>
    );
  }
  function content() {
    switch (page) {
      case "dashboard":
        return overview;
      case "more":
        return (
          <nav className="glass listing">
            {menu}
            {account}
          </nav>
        );
      case "review":
        return <div className="listing">{inbox}</div>;
      case "account":
        return (
          <section className="glass listing">
            <h2>
              <bdi>{username}</bdi>
            </h2>
            <p>{sections.label[locale]}</p>
            <p>
              <bdi>{user.email}</bdi>
            </p>
            {site}
            <button type="button" onClick={() => void signOut()} className="soft">
              <LogOut size={18} />
              {ar ? "تسجيل الخروج" : "Sign out"}
            </button>
          </section>
        );
      case "search":
        return results();
      case "updates":
        return status ?? <div className="listing">{latest}</div>;
      case "agenda":
      case "calendar":
        return (
          status ?? (
            <DashboardAgenda
              ar={ar}
              events={data.events}
              today={today}
              calendar={page === "calendar"}
            />
          )
        );
      case "add":
        return (
          <div className="choices">
            {(Object.keys(actions) as (keyof typeof actions)[]).filter(isTab).map((id) => (
              <DashboardLink
                key={id}
                hash={collections.some((k) => k === id) ? id + "/new" : id}
                className="glass choice"
              >
                <Chip name={id} />
                {actions[id][locale]}
                <ChevronLeft size={17} />
              </DashboardLink>
            ))}
          </div>
        );
      default: {
        const kind = collections.find((k) => k === page);
        const item =
          kind && target
            ? target === "new"
              ? null
              : (kind === "news" ? news.data : entries[kind])?.find((row) => row.id === target)
            : undefined;
        if (kind && target && item === undefined) {
          if (kind === "news" && news.isError) {
            return (
              <p role="alert">
                {ar
                  ? "تعذّر تحميل الخبر. أعد المحاولة."
                  : "Could not load the news item. Try again."}
              </p>
            );
          }
          if (status) return status;
          return (
            <section className="glass listing">
              <p role="status">
                {kind === "news" && news.isPending
                  ? ar
                    ? "جارٍ التحميل…"
                    : "Loading…"
                  : ar
                    ? "تعذّر العثور على السجل."
                    : "Record not found."}
              </p>
              <DashboardLink className="back" hash={kind}>
                {label(kind)}
              </DashboardLink>
            </section>
          );
        }
        return (
          <div className="dashboard-editor" key={location.hash}>
            {renderSection(page, item, setDirty)}
          </div>
        );
      }
    }
  }

  return (
    <div className={"uc-dashboard" + (paused ? " still" : "")}>
      <SiteBackground />
      <div className="workarea">
        <header className="tools">
          <AdminNavigation
            ar={ar}
            sections={sections}
            active={page === "calendar" ? "agenda" : page}
            dashboard={{ label, totals, username }}
          />
          {brand}
          <DashboardLink hash="search" className="find" aria-label={label("search")}>
            <Search size={19} />
            <span>{ar ? "بحث في النادي…" : "Search club…"}</span>
            <kbd>/</kbd>
          </DashboardLink>
          <div className="spacer" />
          {site}
          <div className="divider" />
          <Link
            to={otherLangHref(location.pathname)}
            viewTransition={false}
            hash={location.hash}
            className="tool language"
            aria-label={ar ? "Switch to English" : "التبديل للعربية"}
          >
            {ar ? "EN" : "عربي"}
          </Link>
          <button
            className="tool motion"
            type="button"
            onClick={() => pause(!paused)}
            title={motionTitle}
            aria-label={motionTitle}
          >
            {paused ? <Play size={18} /> : <Pause size={18} />}
          </button>
          <button
            className="tool"
            type="button"
            onClick={toggle}
            aria-label={ar ? "تبديل المظهر" : "Toggle theme"}
            aria-pressed={dark}
          >
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          {hasInbox && (
            <DashboardLink
              className="tool bell"
              hash="review"
              aria-label={ar ? "الإشعارات" : "Notifications"}
            >
              <Bell size={20} />
              {!!feedback.data && <i />}
            </DashboardLink>
          )}
        </header>
        <div className="dashboard-body">
          <div className="pagehead">
            <div>
              {!general && (
                <DashboardLink hash="dashboard" className="back">
                  <ArrowRight size={17} />
                  {ar ? "العودة إلى النظرة العامة" : "Back to overview"}
                </DashboardLink>
              )}
              <h1 ref={heading} tabIndex={-1}>
                {label(page)}
              </h1>
              {general && <p>{ar ? "متابعة نشاط النادي" : "Track club activity"}</p>}
            </div>
            {general && (
              <DashboardLink hash="add" className="primary">
                <Plus size={20} />
                {label("add")}
              </DashboardLink>
            )}
          </div>
          {content()}
        </div>
      </div>
      <nav className="mobile" aria-label={ar ? "التنقّل السفلي" : "Bottom navigation"}>
        {(["dashboard", "review", "add", "agenda", "more"] as const).map((id, index) => {
          if (!available(id)) return null;
          const Icon = icons[id];
          return (
            <DashboardLink
              key={id}
              hash={id}
              aria-current={
                page === id || (id === "agenda" && page === "calendar") ? "page" : undefined
              }
            >
              <Icon size={21} />
              {
                (ar
                  ? ["الرئيسية", "المراجعة", "إضافة", "الأجندة", "المزيد"]
                  : ["Home", "Review", "Add", "Agenda", "More"])[index]
              }
            </DashboardLink>
          );
        })}
      </nav>
    </div>
  );
}
