"use client";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";
import { usePermissions } from "@/lib/permissions";
import { ThemePicker } from "@/components/theme-picker";
import type { CommandPage } from "@/components/command-palette";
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
  Search,
  Settings,
  Users,
  Wallet,
} from "lucide-react";

const CommandPalette = dynamic(() => import("@/components/command-palette").then((module) => module.CommandPalette), { ssr: false });

const primary = [
  { label: "Home", href: "/home", icon: House, module: "dashboard", feature: "home" },
  { label: "My work", href: "/my-work", icon: ListTodo, module: "projects", feature: "my_work" },
  { label: "Projects", href: "/projects", icon: FolderKanban, module: "projects", feature: "projects" },
];
const collaboration = [
  { label: "Messages & notes", href: "/messages", icon: MessagesSquare, module: "dashboard", feature: "messages" },
  { label: "Team activity", href: "/activity", icon: Activity, module: "projects", feature: "activity" },
  { label: "People", href: "/employees", icon: Users, module: "employees", feature: "employees" },
];
const business = [
  { label: "Clients", href: "/clients", icon: Building2, module: "clients", feature: "clients" },
  { label: "Marketing", href: "/marketing", icon: Megaphone, module: "clients", feature: "marketing" },
];
const finance = [
  { label: "Invoices", href: "/invoices", icon: FileText, module: "invoices", feature: "finance" },
  { label: "Payments", href: "/payments", icon: CreditCard, module: "payments", feature: "finance" },
  { label: "Expenses", href: "/expenses", icon: Wallet, module: "expenses", feature: "finance" },
  { label: "Profit & loss", href: "/profit-loss", icon: FileBarChart, module: "dashboard", feature: "finance" },
];
const more = [
  { label: "Attendance & leave", href: "/attendance", icon: CalendarDays, module: "attendance", feature: "attendance" },
  { label: "Payroll", href: "/payroll", icon: Wallet, module: "payroll", feature: "payroll" },
  { label: "Vendors & purchasing", href: "/vendors", icon: Building2, module: "vendors", feature: "purchasing" },
  { label: "Inventory & assets", href: "/inventory", icon: BriefcaseBusiness, module: "inventory", feature: "inventory" },
  { label: "Quotations", href: "/quotations", icon: FileText, module: "quotations", feature: "quotations" },
  { label: "Reports", href: "/reports", icon: FileBarChart, module: "reports", feature: "reports" },
  { label: "Notifications", href: "/notifications", icon: Bell, module: "notifications", feature: "notifications" },
];

export function AppShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user: { id: string; name: string; theme: string };
}) {
  const path = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const access = usePermissions();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [notice, setNotice] = useState(false);
  const [search, setSearch] = useState("");
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      }
      if (e.key === "Escape") {
        setPalette(false);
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
    { label: "Work", items: primary },
    { label: "Team", items: collaboration },
    { label: "Clients", items: business },
    { label: "Finance", items: finance },
    { label: "More", items: more },
  ]
    .map((group) => ({ ...group, items: group.items.filter((item) => canViewModule(item.module) && featureEnabled(item.feature)) }))
    .filter((group) => group.items.length > 0);
  const nav = [
    ...visibleGroups.flatMap((group) => group.items),
    ...(canViewModule("settings")
      ? [{ label: "Settings", href: "/settings", icon: Settings, module: "settings" }]
      : []),
  ];
  const matches: CommandPage[] = nav.filter((item) => item.label.toLowerCase().includes(search.toLowerCase()));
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
      <button
        onClick={() => setPalette(true)}
        className="mt-4 flex items-center gap-2 rounded-lg bg-[var(--bg)] px-3 py-2 text-left"
        style={{ borderColor: "var(--line)", color: "var(--muted)" }}
      >
        <Search size={15} />
        {!collapsed && (
          <>
            <span className="flex-1 text-xs">Search anything...</span>
            <kbd className="rounded bg-[var(--panel)] px-1.5 py-0.5 text-[10px]">Ctrl K</kbd>
          </>
        )}
      </button>
      <nav className="mt-5 flex-1 overflow-y-auto">
        {!collapsed && (
          <p
            className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.14em]"
            style={{ color: "var(--muted)" }}
          >
            Workspace
          </p>
        )}
        {visibleGroups.map((group) => (
          <div key={group.label} className="mb-4">
            {!collapsed && (
              <p
                className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.14em]"
                style={{ color: "var(--muted)" }}
              >
                {group.label}
              </p>
            )}
            {group.items.map(({ label, href, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                onClick={() => setMobileOpen(false)}
                className="mb-1 flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] transition-colors"
                style={{
                  background: path === href || path.startsWith(`${href}/`) ? "var(--accent-soft)" : "transparent",
                  color: path === href || path.startsWith(`${href}/`) ? "var(--accent)" : "var(--muted)",
                  fontWeight: path === href || path.startsWith(`${href}/`) ? 600 : 450,
                }}
              >
                <Icon size={16} />
                {!collapsed && (
                  <span className="flex-1">{label}</span>
                )}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="space-y-1">
        {canViewModule("settings") && <Link href="/settings" className="flex h-9 items-center gap-3 rounded-lg px-3 text-[13px]" style={{ color: path === "/settings" ? "var(--accent)" : "var(--muted)" }}><Settings size={16}/>{!collapsed && <span>Settings</span>}</Link>}
        <Link href="/settings/features" className="flex h-9 items-center gap-3 rounded-lg px-3 text-[13px]" style={{ color: path.startsWith("/settings/features") ? "var(--accent)" : "var(--muted)" }}><Settings size={16}/>{!collapsed && <span>Features & preferences</span>}</Link>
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
              onClick={() =>
                authClient.signOut({ fetchOptions: { onSuccess: () => window.location.assign("/login") } })
              }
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
          <button className="md:hidden" onClick={() => setMobileOpen(true)}>
            <Menu size={19} />
          </button>
          <div className="flex flex-1 items-center gap-2 text-xs" style={{ color: "var(--muted)" }}>
            <Link href="/home" className="hover:underline">Workspace</Link>
            <span>/</span>
            <span className="font-medium capitalize" style={{ color: "var(--text)" }}>
              {path.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ") || "Overview"}
            </span>
          </div>
          <button
            onClick={() => setPalette(true)}
            className="hidden items-center gap-2 rounded-lg bg-[var(--bg)] px-3 py-2 text-xs sm:flex"
            style={{ color: "var(--muted)" }}
          >
            <Search size={14} />
            Quick search<span className="ml-3 rounded bg-[var(--panel)] px-1.5">⌘ K</span>
          </button>
          <ThemePicker userTheme={user.theme} />
          <div className="relative">
            <button
              onClick={() => setNotice(!notice)}
              className="relative rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/5"
              title="Notifications"
              aria-label="Notifications"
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
      {palette && (
        <CommandPalette
          items={matches}
          search={search}
          onSearchChange={setSearch}
          onClose={() => setPalette(false)}
          onSelect={(href) => {
            router.push(href);
            setPalette(false);
            setSearch("");
          }}
        />
      )}
    </div>
  );
}
