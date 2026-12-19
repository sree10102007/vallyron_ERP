"use client";
import Link from "next/link";
import { API_BASE_URL } from "@/lib/api-url";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, Package, Plus, RefreshCw } from "lucide-react";
import { RowActions } from "@/components/row-actions";
import { usePermission } from "@/lib/permissions";

const API = API_BASE_URL;
type Row = Record<string, any>;
const titles: Record<string, string> = { attendance: "Attendance & leave", payroll: "Payroll", vendors: "Vendors & purchasing", inventory: "Inventory & assets", quotations: "Quotations", reports: "Reports center", notifications: "Notifications" };
const field = "h-10 w-full rounded-lg bg-[var(--bg)] px-3 text-sm outline-none";
const primary = "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 text-sm font-medium text-white disabled:opacity-50";
const secondary = "inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--panel)] px-3.5 text-sm font-medium shadow-sm";
const card = "surface rounded-xl p-4 sm:p-5";
const muted = { color: "var(--muted)" } as const;
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format((paise || 0) / 100);
const human = (v: unknown) => String(v ?? "—").replaceAll("_", " ").replace(/\b\w/g, (x) => x.toUpperCase());

async function call(path: string, init?: RequestInit) {
  const response = await fetch(`${API}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error?.message ?? body?.message ?? "Could not complete that action.");
  return body;
}
function Metric({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return <div className={card}><p className="text-xs" style={muted}>{label}</p><p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>{note && <p className="mt-1 text-xs" style={muted}>{note}</p>}</div>;
}
function Rows({ rows, columns }: { rows: Row[]; columns: [string, string, (row: Row) => React.ReactNode][] }) {
  if (!rows.length) return <div className="flex flex-col items-center gap-2 py-8 text-center" style={muted}><span className="flex h-10 w-10 items-center justify-center rounded-full" style={{ background: "var(--bg)", color: "var(--accent)" }}><ClipboardList size={17}/></span><span className="text-xs">Nothing yet</span></div>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b text-xs" style={{ color: "var(--muted)", borderColor: "var(--line)" }}>{columns.map(([key, label]) => <th key={key} className="px-3 py-2.5 font-medium">{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id ?? row.employeeId ?? row.quoteNumber} className="border-b last:border-0" style={{ borderColor: "var(--line)" }}>{columns.map(([key, , render]) => <td key={key} className="px-3 py-3">{render(row)}</td>)}</tr>)}</tbody></table></div>;
}
function Form({ title, children, onSubmit, busy }: { title: string; children: React.ReactNode; onSubmit: (form: HTMLFormElement) => Promise<void>; busy: boolean }) {
  return <form className={`${card} mb-4`} onSubmit={(event) => { event.preventDefault(); void onSubmit(event.currentTarget); }}><h2 className="mb-3 text-sm font-semibold">{title}</h2><div className="grid gap-3 sm:grid-cols-2">{children}</div><button disabled={busy} className={`${primary} mt-4`}><Plus size={15}/>{busy ? "Saving…" : "Save"}</button></form>;
}
function Input({ label, name, type = "text", required = false, step }: { label: string; name: string; type?: string; required?: boolean; step?: string }) {
  return <label className="text-xs font-medium">{label}<input name={name} type={type} required={required} step={step} className={`${field} mt-1.5`}/></label>;
}

function PayrollPayments() {
  const canRecord = usePermission("payroll", "edit");
  const [payments, setPayments] = useState<Row[]>([]);
  const [employees, setEmployees] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const refresh = useCallback(async () => {
    const result = await call("/payroll/payments");
    setPayments(result.data);
    setEmployees(result.employees);
  }, []);
  useEffect(() => { void refresh().catch((cause: Error) => setError(cause.message)); }, [refresh]);
  async function save(form: HTMLFormElement) {
    const input = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await call("/payroll/payments", { method: "POST", body: JSON.stringify({
        ...input, amountPaise: Math.round(Number(input.amountPaise) * 100),
      }) });
      form.reset();
      setNotice("Payroll payment recorded.");
      await refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="mb-5">
    {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
    {notice && <p role="status" className="mb-3 text-sm">{notice}</p>}
    {canRecord && <Form title="Record a payroll payment" busy={busy} onSubmit={save}>
      <label className="text-xs font-medium">Employee<select name="employeeId" required className={`${field} mt-1.5`}>
        <option value="">Choose employee</option>
        {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
      </select></label>
      <label className="text-xs font-medium">Pay period<input name="period" type="month" required defaultValue={today.slice(0, 7)} className={`${field} mt-1.5`} /></label>
      <label className="text-xs font-medium">Paid on<input name="paidOn" type="date" required max={today} defaultValue={today} className={`${field} mt-1.5`} /></label>
      <label className="text-xs font-medium">Amount paid (₹)<input name="amountPaise" type="number" required min="0.01" step="0.01" max="21474836.47" className={`${field} mt-1.5`} /></label>
      <label className="text-xs font-medium">Payment method<select name="method" className={`${field} mt-1.5`}>
        <option value="bank_transfer">Bank transfer</option><option value="upi">UPI</option><option value="cash">Cash</option>
        <option value="cheque">Cheque</option><option value="other">Other</option>
      </select></label>
      <label className="text-xs font-medium">Reference (optional)<input name="reference" maxLength={120} className={`${field} mt-1.5`} /></label>
    </Form>}
    <section className={card}>
      <h2 className="mb-3 text-sm font-semibold">Recorded payments</h2>
      <Rows rows={payments} columns={[
        ["employee", "Employee", (row) => row.employeeName], ["period", "Pay period", (row) => row.period.slice(0, 7)],
        ["date", "Paid on", (row) => row.paidOn], ["amount", "Amount", (row) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(row.amountPaise / 100)],
        ["method", "Method", (row) => row.method === "upi" ? "UPI" : human(row.method)],
        ["reference", "Reference", (row) => row.reference ?? "—"],
      ]} />
    </section>
  </div>;
}

function Quotations({ rows, clients, refresh }: { rows: Row[]; clients: Row[]; refresh: () => Promise<void> }) {
  const canCreate = usePermission("quotations", "create");
  const canEdit = usePermission("quotations", "edit");
  const canDelete = usePermission("quotations", "delete");
  const [editing, setEditing] = useState<Row | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [numberError, setNumberError] = useState("");
  const [notice, setNotice] = useState("");
  const statuses = ["draft", "sent", "accepted", "declined"];
  const options = editing && !clients.some((client) => client.id === editing.clientId)
    ? [{ id: editing.clientId, name: editing.clientName }, ...clients] : clients;

  function select(row: Row | null) {
    setEditing(row);
    setError("");
    setNumberError("");
    setNotice("");
    setFormVersion((version) => version + 1);
  }

  async function save(form: HTMLFormElement) {
    const values = new FormData(form);
    const quoteNumber = String(values.get("quoteNumber") ?? "").trim();
    if (quoteNumber.length < 2) {
      setNumberError("Enter at least two characters for the quote number.");
      form.querySelector<HTMLInputElement>('[name="quoteNumber"]')?.focus();
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await call(editing ? `/quotations/${editing.id}` : "/quotations", {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify({
          quoteNumber, clientId: values.get("clientId"), status: values.get("status"),
          totalPaise: Math.round(Number(values.get("totalPaise")) * 100),
          expiresAt: values.get("expiresAt") || null,
        }),
      });
      select(null);
      setNotice(editing ? "Quotation updated." : "Quotation created.");
      await refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: Row) {
    if (!window.confirm(`Delete quotation ${row.quoteNumber}?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await call(`/quotations/${row.id}`, { method: "DELETE" });
      if (editing?.id === row.id) select(null);
      setNotice("Quotation deleted.");
      await refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {error && <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
    {notice && <p role="status" className="mb-3 text-sm">{notice}</p>}
    {(canCreate || editing) && <form key={formVersion} className={`${card} mb-4`}
      onSubmit={(event) => { event.preventDefault(); void save(event.currentTarget); }}>
      <h2 className="mb-3 text-sm font-semibold">{editing ? `Edit quotation ${editing.quoteNumber}` : "New quotation"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium">Client
          <select name="clientId" required defaultValue={editing?.clientId ?? ""} className={`${field} mt-1.5`}>
            <option value="">Choose a client</option>
            {options.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium">Quote number
          <input name="quoteNumber" maxLength={40} defaultValue={editing?.quoteNumber}
            aria-required="true" aria-invalid={!!numberError} aria-describedby="quotation-number-help"
            className={`${field} mt-1.5`} onChange={() => setNumberError("")} />
          <span id="quotation-number-help" className={`mt-1 block ${numberError ? "text-red-600 dark:text-red-400" : "text-[var(--muted)]"}`} role={numberError ? "alert" : undefined}>
            {numberError || "At least two characters, such as 01."}
          </span>
        </label>
        <label className="text-xs font-medium">Total (₹)
          <input name="totalPaise" type="number" required min="0.01" step="0.01"
            defaultValue={editing ? (editing.totalPaise / 100).toFixed(2) : ""} className={`${field} mt-1.5`} />
        </label>
        <label className="text-xs font-medium">Expires
          <input name="expiresAt" type="date" defaultValue={editing?.expiresAt ?? ""} className={`${field} mt-1.5`} />
        </label>
        <label className="text-xs font-medium">Status
          <select name="status" defaultValue={editing?.status ?? "draft"} className={`${field} mt-1.5`}>
            {statuses.map((status) => <option key={status} value={status}>{human(status)}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-4 flex gap-2">
        <button disabled={busy} className={primary}>{busy ? "Saving…" : editing ? "Save changes" : "Create quotation"}</button>
        {editing && <button type="button" disabled={busy} className={secondary} onClick={() => select(null)}>Cancel</button>}
      </div>
    </form>}
    <section className={card}>
      <h2 className="mb-3 text-sm font-semibold">Quotes</h2>
      <Rows rows={rows} columns={[
        ["number", "Quote", (row) => row.quoteNumber], ["client", "Client", (row) => row.clientName],
        ["total", "Total", (row) => money(row.totalPaise)], ["expires", "Expires", (row) => row.expiresAt ?? "—"],
        ["status", "Status", (row) => human(row.status)],
        ["actions", "Actions", (row) => <RowActions label={`Actions for quotation ${row.quoteNumber}`} actions={[
          ...(canEdit ? [{ label: "Edit", run: () => select(row) }] : []),
          ...(canDelete ? [{ label: "Delete", run: () => { if (!busy) void remove(row); }, destructive: true }] : []),
        ]} />],
      ]} />
    </section>
  </>;
}

const reportMetrics = [
  ["projects", "Projects"], ["openTasks", "Open tasks"], ["completedTasks", "Tasks completed"],
  ["clients", "Clients"], ["openInvoices", "Open invoices"], ["receivablesPaise", "Receivables"],
  ["expensesPaise", "Recorded expenses"], ["callsLast30Days", "Calls in last 30 days"],
] as const;

function ReportDownloads({ data }: { data: Row }) {
  const [metric, setMetric] = useState("");
  const [pending, setPending] = useState<"csv" | "pdf" | null>(null);
  const [error, setError] = useState("");
  const canExport = usePermission("reports", "export");
  async function download(format: "csv" | "pdf") {
    setPending(format);
    setError("");
    try {
      const query = metric ? `?metric=${encodeURIComponent(metric)}` : "";
      const response = await fetch(`${API_BASE_URL}/reports/export/${format}${query}`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not download the report. Try again.");
      const name = response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1];
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = name ?? `vallyron-report.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setPending(null);
    }
  }
  return <>
    {canExport && <section className={`${card} mb-4`} aria-label="Download report">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-medium">Report to download
          <select className={`${field} mt-1 block min-w-44`} value={metric} onChange={(event) => setMetric(event.target.value)}>
            <option value="">Workspace overview</option>
            {reportMetrics.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <button type="button" className={secondary} disabled={pending !== null} onClick={() => void download("csv")}>
          {pending === "csv" ? "Downloading…" : "Download for Excel (.csv)"}
        </button>
        <button type="button" className={secondary} disabled={pending !== null} onClick={() => void download("pdf")}>
          {pending === "pdf" ? "Downloading…" : "Download PDF"}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
    </section>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {reportMetrics.map(([key, label]) => <Metric key={key} label={label}
        value={key === "receivablesPaise" || key === "expensesPaise" ? money(data[key]) : String(data[key] ?? 0)} />)}
    </div>
    <p className="mt-4 text-xs" style={muted}>Live totals from current workspace records. Use Profit &amp; loss for the detailed date-range finance report.</p>
  </>;
}

function attendanceDayKey(value: string) {
  return String(value ?? "").slice(0, 10);
}

function AttendanceCalendar({ rows }: { rows: Row[] }) {
  const today = new Date();
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(() => [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-"));
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const row of rows) {
      const key = attendanceDayKey(row.workDate);
      if (key) result.set(key, (result.get(key) ?? 0) + 1);
    }
    return result;
  }, [rows]);
  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const mondayOffset = (first.getDay() + 6) % 7;
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - mondayOffset);
    return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
  }, [month]);
  const selected = rows.filter((row) => attendanceDayKey(row.workDate) === selectedDay);
  function moveMonth(delta: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + delta, 1);
    setMonth(next);
    setSelectedDay([next.getFullYear(), String(next.getMonth() + 1).padStart(2, "0"), "01"].join("-"));
  }
  const selectedLabel = new Date(selectedDay + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  return <section className={card + " mb-5"} aria-label="Attendance calendar">
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><CalendarDays size={17} style={{ color: "var(--accent)" }}/><h2 className="text-sm font-semibold">Attendance calendar</h2></div>
          <div className="flex items-center gap-2">
            <button type="button" className="rounded-md p-1.5 hover:bg-black/[.04] dark:hover:bg-white/[.05]" aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft size={17}/></button>
            <span className="min-w-28 text-center text-xs font-medium">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
            <button type="button" className="rounded-md p-1.5 hover:bg-black/[.04] dark:hover:bg-white/[.05]" aria-label="Next month" onClick={() => moveMonth(1)}><ChevronRight size={17}/></button>
          </div>
        </div>
        <div className="grid grid-cols-7 text-center text-[10px]" style={muted}>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day} className="py-1">{day}</span>)}</div>
        <div className="grid grid-cols-7 gap-1" role="group" aria-label={month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}>
          {days.map((day) => {
            const key = [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
            const count = counts.get(key) ?? 0;
            const active = key === selectedDay;
            const inMonth = day.getMonth() === month.getMonth();
            return <button key={key} type="button" aria-pressed={active}
              aria-label={day.toLocaleDateString("en-IN", { dateStyle: "full" }) + ": " + count + " attendance records"}
              onClick={() => { setSelectedDay(key); if (!inMonth) setMonth(new Date(day.getFullYear(), day.getMonth(), 1)); }}
              className="flex min-h-10 flex-col items-center justify-center rounded-lg text-xs transition-colors"
              style={{ background: active ? "var(--accent-soft)" : "transparent", color: active ? "var(--accent)" : inMonth ? "var(--text)" : "var(--muted)" }}>
              <span>{day.getDate()}</span><span className="mt-0.5 h-1.5 w-5 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>{count > 0 && <span className="block h-full rounded-full" style={{ width: Math.min(100, count * 25) + "%", background: "var(--accent)" }}/>}</span>
            </button>;
          })}
        </div>
      </div>
      <div className="min-w-0 rounded-xl p-3" style={{ background: "var(--bg)" }}>
        <div className="mb-3 flex items-center justify-between gap-2"><div><p className="text-xs font-semibold">{selectedLabel}</p><p className="mt-1 text-[11px]" style={muted}>{selected.length} check-in {selected.length === 1 ? "record" : "records"}</p></div><CalendarDays size={16} style={{ color: "var(--accent)" }}/></div>
        {selected.length ? <div className="space-y-2">{selected.slice(0, 5).map((row) => <div key={row.id} className="flex items-center justify-between gap-2 rounded-lg p-2 text-xs" style={{ background: "var(--panel)" }}><span className="truncate font-medium">{row.employeeName}</span><span className="shrink-0 capitalize" style={muted}>{human(row.status)}</span></div>)}{selected.length > 5 && <p className="px-1 text-[10px]" style={muted}>+{selected.length - 5} more records</p>}</div> : <p className="py-4 text-center text-xs" style={muted}>No attendance records for this day.</p>}
      </div>
    </div>
  </section>;
}
export function Phase2Workspace({ module }: { module: string }) {
  const [data, setData] = useState<Row>({}); const [clients, setClients] = useState<Row[]>([]); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const canReviewLeave = usePermission("attendance", "edit");
  const canManageLeaveTypes = usePermission("settings", "edit");
  const refresh = useCallback(async () => {
    const path = module === "vendors" ? "/vendors" : `/${module}`;
    const result = await call(path); setData(result);
    if (module === "quotations") { const clientsResult = await call("/clients?page=1&pageSize=100"); setClients(clientsResult.data ?? []); }
    if (module === "vendors") { const po = await call("/purchase-orders"); setData((current) => ({ ...current, purchaseOrders: po.data ?? [] })); }
  }, [module]);
  useEffect(() => { void refresh().catch((e: Error) => setError(e.message)); }, [refresh]);
  async function submit(path: string, form: HTMLFormElement, reload = true) {
    const payload: Record<string, FormDataEntryValue> = Object.fromEntries(new FormData(form).entries());
    for (const key of Object.keys(payload)) if (payload[key] === "") delete payload[key];
    for (const key of ["totalPaise", "unitCostPaise"]) if (payload[key] !== undefined) payload[key] = String(Math.round(Number(payload[key]) * 100));
    setBusy(true); setError("");
    try { await call(path, { method: "POST", body: JSON.stringify(payload) }); form.reset(); window.dispatchEvent(new Event("erp:update")); if (reload) await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save this record."); }
    finally { setBusy(false); }
  }
  async function act(path: string, method = "POST", body?: unknown) {
    setBusy(true); setError(""); try { await call(path, { method, body: body ? JSON.stringify(body) : undefined }); window.dispatchEvent(new Event("erp:update")); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "Could not complete the action."); } finally { setBusy(false); }
  }
  async function updateLeaveAllowance(leaveTypeId: string, form: HTMLFormElement) {
    const annualAllowance = Number(new FormData(form).get("annualAllowance"));
    setBusy(true); setError("");
    try {
      await call(`/leave-types/${leaveTypeId}`, { method: "PATCH", body: JSON.stringify({ annualAllowance }) });
      window.dispatchEvent(new Event("erp:update"));
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the leave allowance.");
    } finally {
      setBusy(false);
    }
  }
  const items: Row[] = Array.isArray(data.data) ? data.data : [];
  const leaveColumns: [string, string, (row: Row) => React.ReactNode][] = [
    ["person", "Team member", (row) => row.employeeName],
    ["type", "Type", (row) => row.leaveType],
    ["dates", "Dates", (row) => `${row.startDate} – ${row.endDate}`],
    ["status", "Status", (row) => human(row.status)],
  ];
  if (canReviewLeave) {
    leaveColumns.push(["decision", "Decision", (row) => row.status === "pending" ? (
      <div className="flex gap-2">
        <button type="button" disabled={busy} className={secondary} onClick={() => void act(`/leave-requests/${row.id}`, "PATCH", { status: "approved" })}>Approve</button>
        <button type="button" disabled={busy} className={secondary} onClick={() => void act(`/leave-requests/${row.id}`, "PATCH", { status: "rejected" })}>Decline</button>
      </div>
    ) : "—"]);
  }
  const leaveBalances = data.balances ?? [];
  return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7">
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3"><h1 className="text-[26px] font-semibold tracking-tight">{titles[module] ?? "Workspace"}</h1><button type="button" className={secondary} aria-label={`Refresh ${titles[module] ?? "workspace"} data`} onClick={() => void refresh().catch((e: Error) => setError(e.message))}><RefreshCw size={15}/> Refresh</button></div>
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

    {module === "attendance" && <>
      <AttendanceCalendar rows={items}/>
      <Link href="/home" className={`${secondary} mb-4`}>Check in or out on Home</Link>
      <section className={`${card} mb-5`}><h2 className="mb-3 text-sm font-semibold">Recent attendance</h2><Rows rows={items} columns={[["person","Team member",r=>r.employeeName],["date","Date",r=>r.workDate],["in","Check in",r=>r.checkIn?new Date(r.checkIn).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}):"—"],["out","Check out",r=>r.checkOut?new Date(r.checkOut).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}):"—"],["status","Status",r=>human(r.status)]]}/></section>
      <Form title="Request time off" busy={busy} onSubmit={(form)=>submit("/leave-requests",form)}><label className="text-xs font-medium">Leave type<select name="leaveTypeId" required className={`${field} mt-1.5`}><option value="">Choose a type</option>{(data.types ?? []).map((t: Row)=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><Input label="From" name="startDate" type="date" required/><Input label="To" name="endDate" type="date" required/></Form>
      <section className={`${card} mb-5`}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><h2 className="text-sm font-semibold">{data.balanceYear ?? new Date().getFullYear()} leave balance</h2><p className="mt-1 text-xs" style={muted}>Weekdays used; public holidays are not configured yet.</p></div>
          <CalendarDays size={18} style={{ color: "var(--accent)" }}/>
        </div>
        {leaveBalances.length ? <div className="grid gap-3 sm:grid-cols-2">{leaveBalances.map((balance: Row) => {
          const progress = balance.allowance > 0 ? Math.min(100, (balance.used / balance.allowance) * 100) : 0;
          return <div key={balance.leaveTypeId} className="rounded-xl p-3" style={{ background: "var(--bg)" }}>
            <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-medium">{balance.name}</p><span className="shrink-0 text-xs" style={muted}>{balance.remaining} left</span></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full" style={{ background: "var(--line)" }}><div className="h-full rounded-full" style={{ width: `${progress}%`, background: "var(--accent)" }}/></div>
            <p className="mt-2 text-[11px]" style={muted}>{balance.used} of {balance.allowance} days used</p>
            {canManageLeaveTypes && <form className="mt-3 flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); void updateLeaveAllowance(balance.leaveTypeId, event.currentTarget); }}>
              <label className="sr-only" htmlFor={`allowance-${balance.leaveTypeId}`}>Annual allowance for {balance.name}</label>
              <input id={`allowance-${balance.leaveTypeId}`} name="annualAllowance" type="number" min="0" max="260" defaultValue={balance.allowance} required className="h-9 w-24 rounded-lg bg-[var(--panel)] px-2 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"/>
              <button type="submit" disabled={busy} className="h-9 rounded-lg px-3 text-xs font-medium disabled:opacity-50" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>Update</button>
            </form>}
          </div>;
        })}</div> : <p className="rounded-xl p-4 text-sm" style={{ background: "var(--bg)", color: "var(--muted)" }}>No leave types are configured.</p>}
      </section>
      {canManageLeaveTypes && <Form title="Add a leave type" busy={busy} onSubmit={(form)=>submit("/leave-types",form)}><Input label="Name" name="name" required/><Input label="Annual allowance (days)" name="annualAllowance" type="number" step="1" required/></Form>}
      <section className={card}><h2 className="mb-3 text-sm font-semibold">Leave requests</h2><Rows rows={data.requests ?? []} columns={leaveColumns}/></section>
    </>}

    {module === "payroll" && <><PayrollPayments /><div className="mb-4 grid gap-3 sm:grid-cols-3"><Metric label="Salary records" value={items.length}/><Metric label="Active monthly payroll" value={money(items.filter((r)=>!r.effectiveTo&&r.payFrequency==="monthly").reduce((n,r)=>n+r.amountPaise,0))} note="Based on current salary records"/><Metric label="Pay frequencies" value={new Set(items.map((r)=>r.payFrequency)).size}/></div><section className={card}><h2 className="mb-3 text-sm font-semibold">Current and past salary records</h2><Rows rows={items} columns={[["person","Employee",r=>r.employeeName],["code","ID",r=>r.employeeCode],["amount","Amount",r=>money(r.amountPaise)],["frequency","Frequency",r=>human(r.payFrequency)],["start","From",r=>r.effectiveFrom],["end","To",r=>r.effectiveTo??"Current"]]}/></section><p className="mt-3 text-xs" style={muted}>Payroll figures are internal records only. This workspace does not calculate statutory deductions or file payroll returns.</p></>}

    {module === "vendors" && <><Form title="Add a vendor" busy={busy} onSubmit={(form)=>submit("/vendors",form)}><Input label="Vendor name" name="name" required/><Input label="Email" name="email" type="email"/><Input label="GSTIN" name="gstin"/><Input label="Address" name="address"/></Form><section className={`${card} mb-5`}><h2 className="mb-3 text-sm font-semibold">Vendors</h2><Rows rows={items} columns={[["name","Name",r=>r.name],["email","Email",r=>r.email??"—"],["gstin","GSTIN",r=>r.gstin??"—"],["address","Address",r=>r.address??"—"]]}/></section><Form title="Create purchase order" busy={busy} onSubmit={(form)=>submit("/purchase-orders",form)}><label className="text-xs font-medium">Vendor<select required name="vendorId" className={`${field} mt-1.5`}><option value="">Choose vendor</option>{items.map((v)=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><Input label="Order number" name="orderNumber" required/><Input label="Total (₹)" name="totalPaise" type="number" step="0.01" required/></Form><section className={card}><h2 className="mb-3 text-sm font-semibold">Purchase orders</h2><Rows rows={data.purchaseOrders??[]} columns={[["number","Order",r=>r.orderNumber],["vendor","Vendor",r=>r.vendorName],["total","Total",r=>money(r.totalPaise)],["status","Status",r=>human(r.status)]]}/></section></>}

    {module === "inventory" && <><Form title="Add an item" busy={busy} onSubmit={(form)=>submit("/inventory",form)}><Input label="SKU" name="sku" required/><Input label="Item name" name="name" required/><Input label="Quantity" name="quantity" type="number" required/><Input label="Unit cost (₹)" name="unitCostPaise" type="number" step="0.01" required/></Form><section className={card}><h2 className="mb-3 text-sm font-semibold">Stock on hand</h2><Rows rows={items} columns={[["sku","SKU",r=>r.sku],["name","Item",r=>r.name],["quantity","Quantity",r=>String(r.quantity)],["unitCost","Unit cost",r=>money(r.unitCostPaise)],["value","Stock value",r=>money(r.quantity*r.unitCostPaise)]]}/></section></>}

    {module === "quotations" && <Quotations rows={items} clients={clients} refresh={refresh} />}

    {module === "reports" && <ReportDownloads data={data} />}

    {module === "notifications" && <><div className="mb-4 flex items-center justify-between"><p className="text-sm" style={muted}>{data.unreadCount ?? 0} unread</p><button className={secondary} disabled={busy || !data.unreadCount} onClick={()=>void act("/notifications/read","PATCH")}><Check size={13}/> Mark all read</button></div><div className="space-y-2">{items.length ? items.map((n)=><article key={n.id} className={`${card} flex gap-3`}><Bell size={16} className="mt-1 shrink-0" style={{color:n.readAt?"var(--muted)":"var(--accent)"}}/><div className="min-w-0 flex-1"><p className="text-sm font-medium">{n.title}</p>{n.body&&<p className="mt-1 text-xs leading-5" style={muted}>{n.body}</p>}<p className="mt-2 text-[10px]" style={muted}>{n.createdAt?new Date(n.createdAt).toLocaleString():""}</p></div>{!n.readAt&&<span className="mt-1 h-2 w-2 rounded-full bg-[var(--accent)]"/>}</article>):<div className={`${card} py-10 text-center text-sm`} style={muted}>You’re all caught up.</div>}</div></>}
  </main>;
}
