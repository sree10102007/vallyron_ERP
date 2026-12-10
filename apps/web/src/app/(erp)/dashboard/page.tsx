"use client";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Percent,
  CalendarDays,
  CircleHelp,
  FileText,
  Plus,
  TrendingUp,
  Wallet,
  Users,
  Building2,
  ArrowUpRight as External,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Overview = {
  revenuePaise: number;
  expensesPaise: number;
  netProfitPaise: number;
  profitMarginBps: number;
  profitMarginChangePp: number;
  outstandingPaise: number;
  receivableChangePct: number;
  activeClients: number;
  headcount: number;
  clientChangePct: number;
  headcountChangePct: number;
  revenueChangePct: number;
  expenseChangePct: number;
  profitChangePct: number;
  monthly: { month: string; income: number; expense: number; profit: number }[];
  topClients: { name: string; totalPaise: number }[];
  expenseBreakdown: { name: string; totalPaise: number }[];
  recentActivity: {
    id: string;
    actorName: string | null;
    summary: string;
    module: string;
    createdAt: string;
  }[];
  upcomingDue: {
    id: string;
    invoiceNumber: string;
    clientName: string;
    dueDate: string;
    balancePaise: number;
    status: string;
  }[];
};
const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    paise / 100,
  );
function period(which: string) {
  const end = new Date(),
    start = new Date(end.getFullYear(), end.getMonth(), 1);
  if (which === "quarter") start.setMonth(Math.floor(end.getMonth() / 3) * 3, 1);
  if (which === "fy") {
    start.setMonth(3, 1);
    if (end.getMonth() < 3) start.setFullYear(start.getFullYear() - 1);
  }
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}
export default function DashboardPage() {
  const [range, setRange] = useState("month");
  const [customFrom, setCustomFrom] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
  );
  const [customTo, setCustomTo] = useState(new Date().toISOString().slice(0, 10));
  const dates = useMemo(
    () => (range === "custom" ? { from: customFrom, to: customTo } : period(range)),
    [range, customFrom, customTo],
  );
  const query = useQuery({
    queryKey: ["dashboard", dates],
    queryFn: async () => {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api"}/dashboard/overview?from=${dates.from}&to=${dates.to}`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Could not load dashboard data");
      const body = (await response.json()) as { data: Overview };
      return body.data;
    },
  });
  const d = query.data;
  const change = (value: number | undefined) =>
    value === undefined
      ? "Compared with previous period"
      : `${value > 0 ? "+" : ""}${value.toFixed(1)}% vs previous period`;
  const cards = [
    {
      label: "Revenue",
      value: d ? money(d.revenuePaise) : "—",
      icon: TrendingUp,
      accent: "#675cf5",
      sub: change(d?.revenueChangePct),
    },
    {
      label: "Expenses",
      value: d ? money(d.expensesPaise) : "—",
      icon: Wallet,
      accent: "#ec8b45",
      sub: change(d?.expenseChangePct),
    },
    {
      label: "Net profit",
      value: d ? money(d.netProfitPaise) : "—",
      icon: ArrowUpRight,
      accent: "#159a70",
      sub: d
        ? `${(d.profitMarginBps / 100).toFixed(1)}% margin · ${change(d.profitChangePct)}`
        : "Compared with previous period",
    },
    {
      label: "Profit margin",
      value: d ? `${(d.profitMarginBps / 100).toFixed(1)}%` : "—",
      icon: Percent,
      accent: "#159a70",
      sub: d
        ? `${d.profitMarginChangePp > 0 ? "+" : ""}${d.profitMarginChangePp.toFixed(1)} pts vs previous period`
        : "Compared with previous period",
    },
    {
      label: "Outstanding",
      value: d ? money(d.outstandingPaise) : "—",
      icon: FileText,
      accent: "#4386dc",
      sub: d ? `${change(d.receivableChangePct)} · across unpaid invoices` : "Across unpaid invoices",
    },
  ];
  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
            {new Intl.DateTimeFormat("en-IN", {
              weekday: "long",
              day: "2-digit",
              month: "long",
              year: "numeric",
            }).format(new Date())}
          </p>
          <h1 className="text-[28px] font-semibold tracking-[-.035em]">
            Good morning <span className="inline-block">✦</span>
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Here’s what’s happening across your business.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="flex h-10 items-center gap-2 rounded-lg border px-3"
            style={{ borderColor: "var(--line)", background: "var(--panel)" }}
          >
            <CalendarDays size={15} style={{ color: "var(--muted)" }} />
            <select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="bg-transparent text-xs outline-none"
            >
              <option value="month">This month</option>
              <option value="quarter">This quarter</option>
              <option value="fy">Financial year</option>
              <option value="custom">Custom range</option>
            </select>
          </div>
          {range === "custom" && (
            <div
              className="flex h-10 items-center gap-2 rounded-lg border px-2"
              style={{ borderColor: "var(--line)", background: "var(--panel)" }}
            >
              <input
                aria-label="Start date"
                type="date"
                value={customFrom}
                max={customTo}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-28 bg-transparent text-[10px] outline-none"
              />
              <span className="text-[10px]" style={{ color: "var(--muted)" }}>
                to
              </span>
              <input
                aria-label="End date"
                type="date"
                value={customTo}
                min={customFrom}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-28 bg-transparent text-[10px] outline-none"
              />
            </div>
          )}
          <a
            href="/invoices"
            className="flex h-10 items-center gap-2 rounded-lg px-3 text-xs font-medium text-white"
            style={{ background: "var(--accent)" }}
          >
            <Plus size={15} />
            New invoice
          </a>
        </div>
      </div>
      {query.isError && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <span>Can’t reach the dashboard API. Start the API and check that the database is migrated.</span>
          <button onClick={() => query.refetch()} className="font-semibold">
            Retry
          </button>
        </div>
      )}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map(({ label, value, icon: Icon, accent, sub }) => (
          <article key={label} className="surface p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium" style={{ color: "var(--muted)" }}>
                {label}
              </span>
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ background: `${accent}12`, color: accent }}
              >
                <Icon size={16} />
              </span>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-[25px] font-semibold tracking-tight">
                {query.isLoading ? (
                  <span className="inline-block h-7 w-28 animate-pulse rounded bg-black/5 dark:bg-white/10" />
                ) : (
                  value
                )}
              </span>
            </div>
            <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>
              {sub}
            </p>
          </article>
        ))}
      </section>
      <section className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[1.75fr_1fr]">
        <article className="surface p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-sm font-semibold">Profit & loss</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                Income and expenses over time
              </p>
            </div>
            <a href="/profit-loss" className="text-xs font-medium" style={{ color: "var(--accent)" }}>
              View statement <External className="ml-1 inline" size={12} />
            </a>
          </div>
          <div className="mt-5 h-[265px]">
            {query.isLoading ? (
              <div className="h-full animate-pulse rounded-xl bg-black/[.025] dark:bg-white/[.03]" />
            ) : d?.monthly.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={d.monthly}>
                  <defs>
                    <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#675cf5" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#675cf5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tickFormatter={(v) => new Date(`${v}-02`).toLocaleDateString("en-IN", { month: "short" })}
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    stroke="var(--muted)"
                  />
                  <YAxis
                    tickFormatter={(v) => `₹${Math.round(v / 100000) / 10}L`}
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    stroke="var(--muted)"
                    width={42}
                  />
                  <Tooltip
                    formatter={(value) => money(Number(value))}
                    contentStyle={{
                      borderRadius: 10,
                      borderColor: "var(--line)",
                      background: "var(--panel)",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Income"
                    stroke="#675cf5"
                    strokeWidth={2}
                    fill="url(#incomeFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Expenses"
                    stroke="#e58d50"
                    strokeWidth={2}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <div
                  className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  <TrendingUp size={18} />
                </div>
                <p className="text-sm font-medium">Your financial picture starts here</p>
                <p className="mt-1 max-w-xs text-xs" style={{ color: "var(--muted)" }}>
                  Create an invoice or record an expense to see your monthly trend.
                </p>
              </div>
            )}
          </div>
          <div className="mt-2 flex gap-5 text-[11px]" style={{ color: "var(--muted)" }}>
            <span>
              <i className="mr-2 inline-block h-2 w-2 rounded-full bg-violet-500" />
              Income
            </span>
            <span>
              <i className="mr-2 inline-block h-2 w-2 rounded-full bg-orange-400" />
              Expenses
            </span>
          </div>
        </article>
        <article className="surface p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-sm font-semibold">Business pulse</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                Your team and relationships
              </p>
            </div>
            <CircleHelp size={15} style={{ color: "var(--muted)" }} />
          </div>
          <div className="mt-7 space-y-6">
            {[
              {
                label: "Active clients",
                value: d?.activeClients,
                Icon: Building2,
                color: "#675cf5",
                href: "/clients",
                change: d?.clientChangePct,
              },
              {
                label: "Team members",
                value: d?.headcount,
                Icon: Users,
                color: "#199a72",
                href: "/employees",
                change: d?.headcountChangePct,
              },
            ].map((x) => (
              <a href={x.href} key={x.label} className="flex items-center gap-3">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ background: `${x.color}12`, color: x.color }}
                >
                  <x.Icon size={18} />
                </span>
                <span className="flex-1 text-xs" style={{ color: "var(--muted)" }}>
                  {x.label}
                </span>
                <strong className="text-lg">{query.isLoading ? "—" : (x.value ?? 0)}</strong>
                <small className="text-[10px]" style={{ color: "var(--muted)" }}>
                  {query.isLoading
                    ? ""
                    : `${x.change && x.change > 0 ? "+" : ""}${(x.change ?? 0).toFixed(1)}%`}
                </small>
                <External size={14} style={{ color: "var(--muted)" }} />
              </a>
            ))}
          </div>
          <div className="mt-8 rounded-xl p-4" style={{ background: "var(--accent-soft)" }}>
            <p className="text-xs font-semibold">Keep your books current</p>
            <p className="mt-1 text-[11px] leading-5" style={{ color: "var(--muted)" }}>
              Add invoices and expenses as they happen to get a useful, real-time view.
            </p>
            <div className="mt-3 flex gap-2">
              <a
                href="/invoices"
                className="rounded-md bg-[var(--accent)] px-3 py-2 text-[10px] font-semibold text-white"
              >
                Create invoice
              </a>
              <a
                href="/expenses"
                className="rounded-md border px-3 py-2 text-[10px] font-semibold"
                style={{ borderColor: "var(--line)" }}
              >
                Add expense
              </a>
            </div>
          </div>
        </article>
      </section>
      <section className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <article className="surface p-5">
          <div>
            <h2 className="text-sm font-semibold">Revenue by client</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Top five clients for this period
            </p>
          </div>
          {d?.topClients.length ? (
            <div className="mt-4 h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.topClients} layout="vertical" margin={{ left: 12, right: 15 }}>
                  <CartesianGrid stroke="var(--line)" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => `₹${Math.round(v / 100000) / 10}L`}
                    fontSize={10}
                    stroke="var(--muted)"
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    fontSize={10}
                    stroke="var(--muted)"
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip formatter={(v) => money(Number(v))} />
                  <Bar dataKey="totalPaise" name="Revenue" fill="#675cf5" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-12 text-center text-xs" style={{ color: "var(--muted)" }}>
              Client revenue will appear after invoices are issued.
            </p>
          )}
        </article>
        <article className="surface p-5">
          <div>
            <h2 className="text-sm font-semibold">Expense breakdown</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Spend by category for this period
            </p>
          </div>
          {d?.expenseBreakdown.length ? (
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <div className="h-[210px] w-full sm:w-1/2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={d.expenseBreakdown}
                      dataKey="totalPaise"
                      nameKey="name"
                      innerRadius={54}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {d.expenseBreakdown.map((_, i) => (
                        <Cell
                          key={i}
                          fill={["#675cf5", "#36a886", "#e58d50", "#498dd4", "#c36aa7", "#a2a6b2"][i % 6]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => money(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2">
                {d.expenseBreakdown.map((x, i) => (
                  <div key={x.name} className="flex items-center gap-2 text-[10px]">
                    <i
                      className="h-2 w-2 rounded-full"
                      style={{
                        background: ["#675cf5", "#36a886", "#e58d50", "#498dd4", "#c36aa7", "#a2a6b2"][i % 6],
                      }}
                    />
                    <span className="max-w-28 truncate" style={{ color: "var(--muted)" }}>
                      {x.name}
                    </span>
                    <b>{money(x.totalPaise)}</b>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="py-12 text-center text-xs" style={{ color: "var(--muted)" }}>
              Expense categories will appear when expenses are recorded.
            </p>
          )}
        </article>
      </section>
      <section className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <article className="surface p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Recent activity</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                A running history of your workspace
              </p>
            </div>
            <a href="/settings/audit" className="text-xs" style={{ color: "var(--accent)" }}>
              View all
            </a>
          </div>
          {d?.recentActivity.length ? (
            <div className="mt-3 divide-y" style={{ borderColor: "var(--line)" }}>
              {d.recentActivity.map((x) => (
                <div key={x.id} className="flex items-center gap-3 py-3">
                  <span className="h-2 w-2 rounded-full bg-violet-500" />
                  <span className="min-w-0 flex-1 truncate text-xs">
                    {x.summary}
                    <small className="mt-1 block" style={{ color: "var(--muted)" }}>
                      {x.actorName || "System"} · {x.module}
                    </small>
                  </span>
                  <time className="shrink-0 text-[10px]" style={{ color: "var(--muted)" }}>
                    {new Date(x.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                  </time>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-9 text-center text-xs" style={{ color: "var(--muted)" }}>
              No workspace changes have been logged yet.
            </p>
          )}
        </article>
        <article className="surface p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Upcoming due dates</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                Invoices due in the next two weeks
              </p>
            </div>
            <a href="/invoices" className="text-xs" style={{ color: "var(--accent)" }}>
              All invoices
            </a>
          </div>
          {d?.upcomingDue.length ? (
            <div className="mt-3 divide-y" style={{ borderColor: "var(--line)" }}>
              {d.upcomingDue.map((x) => (
                <div key={x.id} className="flex items-center gap-3 py-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                    <FileText size={15} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium">
                    {x.invoiceNumber}
                    <small className="mt-1 block font-normal" style={{ color: "var(--muted)" }}>
                      {x.clientName} · due{" "}
                      {new Date(x.dueDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                    </small>
                  </span>
                  <strong className="text-xs">{money(x.balancePaise)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-9 text-center text-xs" style={{ color: "var(--muted)" }}>
              No invoices due in the next two weeks.
            </p>
          )}
        </article>
      </section>
    </div>
  );
}
