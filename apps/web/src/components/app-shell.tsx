"use client";
import { API_BASE_URL } from "@/lib/api-url";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { attendanceRequest, CheckoutSummary, saveCheckout } from "@/components/home-attendance";
import { authClient } from "@/lib/auth-client";
import { usePermissions } from "@/lib/permissions";
import { ThemePicker } from "@/components/theme-picker";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  CreditCard,
  Activity,
  FolderKanban,
  House,
  ListTodo,
  Megaphone,
  MessagesSquare,
  FileBarChart,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  Users,
  Wallet,
} from "lucide-react";

const primary = [
  { label: "Home", href: "/home", icon: House, module: "dashboard", feature: "home" },
  { label: "My work", href: "/my-work", icon: ListTodo, module: "projects", feature: "my_work" },
  { label: "Projects", href: "/projects", icon: FolderKanban, module: "projects", feature: "projects" },
];
const collaboration = [
  { label: "Messages & notes", href: "/messages", icon: MessagesSquare, module: "dashboard", feature: "messages" },
  { label: "Team activity", href: "/activity", icon: Activity, module: "projects", feature: "activity" },
  { label: "People", href: "/employees", icon: Users, module: "employees", feature: "employees" },
  { label: "Teams", href: "/teams", icon: Users, module: "employees", feature: "teams" },
  { label: "Attendance & leave", href: "/attendance", icon: CalendarDays, module: "attendance", feature: "attendance" },
];
const business = [
  { label: "Clients", href: "/clients", icon: Building2, module: "clients", feature: "clients" },
  { label: "Marketing", href: "/marketing", icon: Megaphone, module: "clients", feature: "marketing" },
  { label: "Quotations", href: "/quotations", icon: FileText, module: "quotations", feature: "quotations" },
];
const finance = [
  { label: "Invoices", href: "/invoices", icon: FileText, module: "invoices", feature: "finance" },
  { label: "Payments", href: "/payments", icon: CreditCard, module: "payments", feature: "finance" },
  { label: "Expenses", href: "/expenses", icon: Wallet, module: "expenses", feature: "finance" },
  { label: "Profit & loss", href: "/profit-loss", icon: FileBarChart, module: "dashboard", feature: "finance" },
];
const more = [
  { label: "Payroll", href: "/payroll", icon: Wallet, module: "payroll", feature: "payroll" },
  { label: "Vendors & purchasing", href: "/vendors", icon: Building2, module: "vendors", feature: "purchasing" },
  { label: "Inventory & assets", href: "/inventory", icon: BriefcaseBusiness, module: "inventory", feature: "inventory" },
  { label: "Reports", href: "/reports", icon: FileBarChart, module: "reports", feature: "reports" },
];

export function AppShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user: { id: string; name: string; theme: string };
}) {
  const path = usePathname();
  const queryClient = useQueryClient();
  const access = usePermissions();
  const [collapsed, setCollapsed] = useState(false);
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notice, setNotice] = useState(false);
  const [signOutSession, setSignOutSession] = useState<string | null>(null);
  const [signOutError, setSignOutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  async function finishSignOut() {
    const { error } = await authClient.signOut();
    if (error) throw new Error(error.message ?? "Could not sign out. Try again.");
    window.location.assign("/login");
  }
  async function startSignOut() {
    setSigningOut(true);
    setSignOutError("");
    try {
      if (canViewModule("attendance")) {
        const attendance = await attendanceRequest("today");
        if (attendance.activeSince) {
          setSignOutSession(attendance.activeSince);
          return;
        }
      }
      await finishSignOut();
    } catch (cause) {
      setSignOutError((cause as Error).message);
    } finally {
      setSigningOut(false);
    }
  }
  const api = API_BASE_URL;
  useEffect(() => {
    let lastSent = 0;
    const heartbeat = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastSent < 30_000) return;
      lastSent = Date.now();
      void fetch(`${API_BASE_URL}/employees/presence`, { method: "POST", credentials: "include" }).catch(() => undefined);
    };
    heartbeat();
    const timer = window.setInterval(heartbeat, 45_000);
    document.addEventListener("visibilitychange", heartbeat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", heartbeat);
    };
  }, []);
  const { data: featureFlags = {} } = useQuery<Record<string, boolean>>({
    queryKey: ["features"],
    queryFn: async () => {
      const response = await fetch(`${api}/features`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load workspace features");
      const result = (await response.json()) as { data?: { key: string; available: boolean }[] };
      return Object.fromEntries((result.data ?? []).map((item) => [item.key, item.available]));
    },
    staleTime: 5 * 60 * 1000,
  });
  const { data: notifications = [] } = useQuery<
    { id: string; title: string; body: string | null; href: string | null; readAt: string | null }[]
  >({
    queryKey: ["notifications"],
    refetchInterval: 15_000,
    queryFn: async () => {
      const response = await fetch(`${api}/notifications`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load notifications");
      const result = (await response.json()) as { data?: unknown };
      const data = result.data;
      const items = Array.isArray(data) ? data : (data as { data?: unknown } | undefined)?.data;
      return Array.isArray(items) ? items : [];
    },
  });
  const markNotificationsRead = async () => {
    const readAt = new Date().toISOString();
    queryClient.setQueryData<typeof notifications>(["notifications"], (items = []) =>
      items.map((item) => ({ ...item, readAt })),
    );
    try {
      const response = await fetch(`${api}/notifications/read`, {
        method: "PATCH",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Could not mark notifications as read");
    } catch {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
  };
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        setNotice(false);
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  const canViewModule = (module: string) =>
    access.roles.includes("super_admin") || access.permissions.includes(`${module}:view`);
  const featureEnabled = (key: string) => featureFlags[key] ?? true;
  const visibleGroups = [
    { label: "Track", items: primary },
    { label: "Team", items: collaboration },
    { label: "Clients", items: business },
    { label: "Finance", items: finance },
    { label: "More", items: more },
  ]
    .map((group) => ({ ...group, items: group.items.filter((item) => canViewModule(item.module) && featureEnabled(item.feature)) }))
    .filter((group) => group.items.length > 0);
  const nav = [
    ...visibleGroups.flatMap((group) => group.items),
    ...(canViewModule("notifications") && featureEnabled("notifications")
      ? [{ label: "Notifications", href: "/notifications", icon: Bell, module: "notifications" }]
      : []),
    ...(canViewModule("settings")
      ? [{ label: "Settings", href: "/settings", icon: Settings, module: "settings" }]
      : []),
  ];

  const sidebar = (
    <aside
      style={{ width: collapsed ? 76 : 248 }}
      className="flex h-full shrink-0 flex-col p-3 transition-[width] duration-200"
    >
      <div className="flex h-12 items-center gap-3 px-2">
        <div className="flex h-9 w-11 items-center justify-center rounded-lg bg-[#090909] px-1.5">
          <Image
            src="/vallyron-symbol.png"
            alt=""
            width={48}
            height={30}
            priority
            className="h-auto w-full"
          />
        </div>
        {!collapsed && (
          <>
            <span className="text-[15px] font-semibold tracking-tight">Vallyron</span>
            <button
              title="Collapse sidebar"
              onClick={() => setCollapsed(true)}
              className="ml-auto rounded-md p-1"
              style={{ color: "var(--muted)" }}
            >
              <ArrowLeft size={15} />
            </button>
          </>
        )}
      </div>
      {collapsed && (
        <button
          title="Expand sidebar"
          onClick={() => setCollapsed(false)}
          className="my-2 rounded-md p-2"
          style={{ color: "var(--muted)" }}
        >
          <ArrowRight size={15} />
        </button>
      )}

      <nav className="mt-5 flex-1 overflow-y-auto">
        {!collapsed && (
          <p
            className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.14em]"
            style={{ color: "var(--muted)" }}
          >
            Workspace
          </p>
        )}
        {visibleGroups.map((group) => {
          const canCollapse = group.label === "Finance" || group.label === "More";
          const isOpen = !closedGroups[group.label];
          return (
            <div key={group.label} className="mb-4">
              {!collapsed && (canCollapse ? (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-label={group.label + " navigation"}
                  onClick={() => setClosedGroups((current) => ({ ...current, [group.label]: !isOpen }))}
                  className="mb-2 flex w-full items-center justify-between px-3 text-[10px] font-semibold uppercase tracking-[.14em]"
                  style={{ color: "var(--muted)" }}
                >
                  {group.label}
                  <ChevronDown size={13} className={"transition-transform " + (isOpen ? "rotate-180" : "")} />
                </button>
              ) : (
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.14em]" style={{ color: "var(--muted)" }}>
                  {group.label}
                </p>
              ))}
              {(!canCollapse || collapsed || isOpen) && group.items.map(({ label, href, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  prefetch={primary.some((item) => item.href === href) ? undefined : false}
                  aria-current={path === href ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  onClick={() => setMobileOpen(false)}
                  className="mb-1 flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] transition-colors"
                  style={{
                    background: path === href || path.startsWith(href + "/") ? "var(--accent-soft)" : "transparent",
                    color: path === href || path.startsWith(href + "/") ? "var(--accent)" : "var(--muted)",
                    fontWeight: path === href || path.startsWith(href + "/") ? 600 : 450,
                  }}
                >
                  <Icon size={16} />
                  {!collapsed && <span className="flex-1">{label}</span>}
                </Link>
              ))}
            </div>
          );
        })}
        {canViewModule("notifications") && featureEnabled("notifications") && (
          <div className="mb-4">
            {!collapsed && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.14em]" style={{ color: "var(--muted)" }}>Updates</p>}
            <Link
              href="/notifications"
              prefetch={false}
              aria-current={path === "/notifications" ? "page" : undefined}
              title={collapsed ? "Notifications" : undefined}
              onClick={() => setMobileOpen(false)}
              className="mb-1 flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] transition-colors"
              style={{
                background: path === "/notifications" ? "var(--accent-soft)" : "transparent",
                color: path === "/notifications" ? "var(--accent)" : "var(--muted)",
                fontWeight: path === "/notifications" ? 600 : 450,
              }}
            >
              <Bell size={16} />
              {!collapsed && <span className="flex-1">Notifications</span>}
            </Link>
          </div>
        )}
      </nav>
      <div className="space-y-1">
        {canViewModule("settings") && <Link href="/settings" aria-label="Settings" onClick={() => setMobileOpen(false)} className="flex h-9 items-center gap-3 rounded-lg px-3 text-[13px]" style={{ color: path === "/settings" ? "var(--accent)" : "var(--muted)" }}><Settings size={16}/>{!collapsed && <span>Settings</span>}</Link>}
        <Link href="/settings/features" aria-label="Features & preferences" onClick={() => setMobileOpen(false)} className="flex h-9 items-center gap-3 rounded-lg px-3 text-[13px]" style={{ color: path.startsWith("/settings/features") ? "var(--accent)" : "var(--muted)" }}><Settings size={16}/>{!collapsed && <span>Features & preferences</span>}</Link>
      </div>
      <div className="mt-2 flex items-center gap-2 rounded-xl p-2" style={{ background: "var(--bg)" }}>
        <div
          className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold"
          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
        >
          {user.name
            .split(/\s+/)
            .map((s) => s[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </div>
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{user.name}</p>
              <p className="truncate font-mono text-[10px]" style={{ color: "var(--muted)" }} title={`User ID: ${user.id}`}>
                ID {user.id}
              </p>
            </div>
            <button
            type="button"
              title="Sign out"
            aria-label="Sign out"
              disabled={signingOut}
              onClick={() => void startSignOut()}
              className="p-1"
              style={{ color: "var(--muted)" }}
            >
              <LogOut size={15} />
            </button>
          </>
        )}
      </div>
    </aside>
  );
  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "var(--bg)" }}>
      {signOutSession && <CheckoutSummary signOut onCancel={() => setSignOutSession(null)} onSave={async (summary) => {
        await saveCheckout(signOutSession, summary);
        await finishSignOut();
      }} />}
      {signOutError && <p role="alert" className="surface fixed bottom-4 right-4 z-50 p-3 text-sm">{signOutError}</p>}
      <div className="hidden md:block">{sidebar}</div>
      {mobileOpen && (
        <>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-40 bg-black/30 md:hidden"
          />
          <div className="fixed inset-y-0 left-0 z-50 bg-[var(--panel)] md:hidden">
            {sidebar}
          </div>
        </>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="flex h-[62px] shrink-0 items-center gap-3 px-4 shadow-[0_1px_12px_rgba(48,40,32,.035)] sm:px-7"
          style={{ background: "var(--panel)" }}
        >
          <button className="md:hidden" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
            <Menu size={19} />
          </button>
          <div className="flex flex-1 items-center gap-2 text-xs" style={{ color: "var(--muted)" }}>
            <Link href="/home" className="hover:underline">Workspace</Link>
            <span>/</span>
            <span className="font-medium capitalize" style={{ color: "var(--text)" }}>
              {nav.find((item) => item.href === path)?.label ??
                nav.find((item) => path.startsWith(`${item.href}/`))?.label ?? "Workspace"}
            </span>
          </div>

          <ThemePicker userTheme={user.theme} />
          <div className="relative">
            <button
              onClick={() => setNotice(!notice)}
              className="relative rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/5"
              title="Notifications"
              aria-label="Notifications"
              aria-expanded={notice}
            >
              <Bell size={17} />
              {notifications.some((item) => !item.readAt) && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />}
            </button>
            {notice && (
                <div className="surface absolute right-0 top-11 z-30 w-[min(340px,calc(100vw-1rem))] overflow-hidden">
                  <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: "var(--line)" }}>
                    <p className="text-sm font-semibold">Notifications</p>
                    {notifications.some((item) => !item.readAt) && <button className="text-xs" style={{ color: "var(--accent)" }} onClick={() => void markNotificationsRead()}>Mark all read</button>}
                  </div>
                  <div className="max-h-80 overflow-auto">
                    {notifications.length ? notifications.slice(0, 8).map((item) => <Link key={item.id} href={item.href ?? "/home"} onClick={() => setNotice(false)} className="block border-b px-4 py-3 last:border-0 hover:bg-black/[.025] dark:hover:bg-white/[.035]" style={{ borderColor: "var(--line)" }}>
                      <p className="text-xs font-medium">{item.title}</p>
                      {item.body && <p className="mt-1 line-clamp-2 text-xs" style={{ color: "var(--muted)" }}>{item.body}</p>}
                    </Link>) : <p className="px-4 py-8 text-center text-xs" style={{ color: "var(--muted)" }}>You’re all caught up.</p>}
                  </div>
                  <Link href="/home" onClick={() => setNotice(false)} className="block border-t px-4 py-2.5 text-center text-xs" style={{ borderColor: "var(--line)", color: "var(--accent)" }}>Open home</Link>
                </div>
            )}
          </div>
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
            title={`User ID: ${user.id}`}
            aria-label={`Signed in as ${user.name}. User ID ${user.id}`}
          >
            {user.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
          </button>
        </header>
        <main className="flex-1 overflow-auto">
          <div key={path} className="mx-auto w-full max-w-[1440px] p-4 sm:p-7 lg:p-9">
            {children}
          </div>
        </main>
      </div>

    </div>
  );
}
