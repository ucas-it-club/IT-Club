import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  BookOpen,
  ClipboardList,
  Folder,
  Handshake,
  HeartHandshake,
  Images,
  Inbox,
  LayoutDashboard,
  Mail,
  Menu,
  MessageSquare,
  Newspaper,
  Pin,
  PinOff,
  Settings,
  ShieldCheck,
  Trophy,
  UserRoundPlus,
  Users,
} from "lucide-react";
import { SidebarContent, SidebarHeader, SidebarFooter } from "@/components/ui/sidebar";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import logo from "@/assets/ucas-logo.webp";
import type { AdminSections } from "@/lib/club/admin-sections";
import type { DashboardPage } from "@/lib/club/dashboard";
import { navigationGroups } from "@/lib/club/admin-navigation";
import { DashboardLink } from "./DashboardLink";
import "./admin-navigation.css";

const icons = {
  dashboard: LayoutDashboard,
  agenda: CalendarDays,
  review: Inbox,
  events: CalendarDays,
  members: Users,
  news: Newspaper,
  partners: Handshake,
  media: Images,
  achievements: Trophy,
  contributions: HeartHandshake,
  joinRequests: UserRoundPlus,
  resources: BookOpen,
  responses: ClipboardList,
  contactMessages: Mail,
  feedback: MessageSquare,
  admins: ShieldCheck,
  settings: Settings,
  content: Folder,
  people: Users,
  inbox: Inbox,
};

type Props = {
  ar: boolean;
  sections: AdminSections;
  active: string;
  dashboard: {
    username: string;
    label: (id: DashboardPage) => string;
    totals: Partial<Record<DashboardPage, number | undefined>>;
  };
};

function MenuItems({ ar, sections, active, dashboard }: Props) {
  const groups = navigationGroups(sections.tabs);
  const locale = ar ? 0 : 1;
  const selected = groups.find(({ items }) => items.some((id) => id === active))?.key;
  const [expanded, setExpanded] = useState(selected === "overview" ? "content" : selected);
  function item(id: (typeof groups)[number]["items"][number]) {
    const Icon = icons[id];
    const name = dashboard.label(id);
    const count = dashboard.totals[id];
    const children = (
      <>
        <Icon size={19} />
        <span>{name}</span>
        {!!count && <span className="admin-nav-count">{count}</span>}
      </>
    );
    const props = { className: "admin-nav-item", "aria-label": name, title: name };
    return (
      <DashboardLink
        key={id}
        hash={id}
        {...props}
        aria-current={id === active ? "page" : undefined}
      >
        {children}
      </DashboardLink>
    );
  }
  return (
    <nav aria-label={ar ? "أقسام الإدارة" : "Administration sections"}>
      {groups.map(({ key, label, items }) => {
        if (key === "overview" || key === "settings") return items.map(item);
        const Icon = icons[key];
        const open = expanded === key;
        return (
          <div key={key} className="admin-nav-group" data-selected={selected === key}>
            <button
              type="button"
              className="admin-nav-item"
              aria-expanded={open}
              aria-label={label[locale]}
              onClick={() => setExpanded(open ? undefined : key)}
            >
              <Icon size={20} />
              <span>{label[locale]}</span>
              <ChevronDown className="admin-nav-chevron" size={16} />
            </button>
            <div className="admin-nav-sub" hidden={!open}>
              {items.map(item)}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

export function AdminNavigation(props: Props) {
  const { ar, active, sections, dashboard } = props;
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const open = pinned || hover || focus;
  const title = ar ? "أقسام الإدارة" : "Administration sections";
  const pin = pinned
    ? ar
      ? "إلغاء تثبيت القائمة"
      : "Unpin sidebar"
    : ar
      ? "تثبيت القائمة"
      : "Pin sidebar";
  const badge = (
    <>
      <img src={logo} alt="" width={40} height={40} />
      <span dir="ltr">UCAS IT CLUB</span>
    </>
  );
  const content = (
    <>
      <SidebarHeader className="admin-nav-brand">
        <DashboardLink hash="dashboard" aria-label={dashboard.label("dashboard")}>
          {badge}
        </DashboardLink>
      </SidebarHeader>
      <SidebarContent>
        <MenuItems key={active} {...props} />
      </SidebarContent>
      <SidebarFooter className="admin-nav-footer">
        <DashboardLink hash="account" aria-label={dashboard.label("account")}>
          <b>{dashboard.username.charAt(0)}</b>
          <span>
            <bdi>{dashboard.username}</bdi>
            <small>{sections.label[ar ? 0 : 1]}</small>
          </span>
        </DashboardLink>
      </SidebarFooter>
    </>
  );
  return (
    <>
      <aside
        className="admin-nav-panel admin-nav-desktop"
        data-open={open}
        data-pinned={pinned}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") {
            clearTimeout(timer.current);
            setHover(true);
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") timer.current = setTimeout(() => setHover(false), 220);
        }}
        onFocus={(e) => {
          if (e.target.matches(":focus-visible")) setFocus(true);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.currentTarget.querySelector("button")?.focus();
            setFocus(false);
            setHover(false);
            setPinned(false);
          }
        }}
        onClick={(e) => {
          if (!open && e.target instanceof Element && e.target.closest(".admin-nav-group"))
            setPinned(true);
        }}
      >
        <button
          type="button"
          className="admin-nav-pin admin-nav-item"
          aria-label={pin}
          aria-pressed={pinned}
          onClick={() => {
            setHover(false);
            setFocus(false);
            setPinned(!pinned);
          }}
        >
          {pinned ? <PinOff size={18} /> : <Pin size={18} />}
          <span>{pin}</span>
        </button>
        {content}
      </aside>
      <Sheet key={active}>
        <SheetTrigger className="admin-nav-trigger" aria-label={title}>
          <Menu size={21} />
        </SheetTrigger>
        <SheetContent
          className="admin-nav-panel admin-nav-drawer"
          dir={ar ? "rtl" : "ltr"}
          side={ar ? "right" : "left"}
          aria-describedby={undefined}
        >
          <SheetTitle className="sr-only">{title}</SheetTitle>
          {content}
        </SheetContent>
      </Sheet>
    </>
  );
}
