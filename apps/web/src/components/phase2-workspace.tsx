"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Check, ClipboardList, Package, Plus, RefreshCw } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
type Row = Record<string, any>;
const titles: Record<string, string> = { attendance: "Attendance & leave", payroll: "Payroll", vendors: "Vendors & purchasing", inventory: "Inventory & assets", quotations: "Quotations", reports: "Reports center", notifications: "Notifications" };
const descriptions: Record<string, string> = { attendance: "Keep attendance and leave requests visible to the team.", payroll: "Review the current salary records on file for each employee.", vendors: "Keep supplier details and purchasing records together.", inventory: "Track equipment and stock quantities in one place.", quotations: "Prepare and track client quotes before they become invoices.", reports: "A live snapshot of delivery, clients, cash and outreach.", notifications: "Updates that need your attention, collected in one place." };
const field = "h-10 w-full rounded-lg border bg-transparent px-3 text-sm outline-none focus:border-[var(--accent)]";
const primary = "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 text-sm font-medium text-white disabled:opacity-50";
const secondary = "inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-xs font-medium";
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
function Rows({ rows, columns }: { rows: Row[]; columns: [string, string, (row: Row) => string][] }) {
  if (!rows.length) return <div className="py-10 text-center text-sm" style={muted}>Nothing here yet. New records will show up here.</div>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b text-xs" style={{ color: "var(--muted)", borderColor: "var(--line)" }}>{columns.map(([key, label]) => <th key={key} className="px-3 py-2.5 font-medium">{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id ?? row.employeeId ?? row.quoteNumber} className="border-b last:border-0" style={{ borderColor: "var(--line)" }}>{columns.map(([key, , render]) => <td key={key} className="px-3 py-3">{render(row)}</td>)}</tr>)}</tbody></table></div>;
}
function Form({ title, children, onSubmit, busy }: { title: string; children: React.ReactNode; onSubmit: (form: HTMLFormElement) => Promise<void>; busy: boolean }) {
  return <form className={`${card} mb-4`} onSubmit={(event) => { event.preventDefault(); void onSubmit(event.currentTarget); }}><h2 className="mb-3 text-sm font-semibold">{title}</h2><div className="grid gap-3 sm:grid-cols-2">{children}</div><button disabled={busy} className={`${primary} mt-4`}><Plus size={15}/>{busy ? "Saving…" : "Save"}</button></form>;
}
function Input({ label, name, type = "text", required = false, step }: { label: string; name: string; type?: string; required?: boolean; step?: string }) {
  return <label className="text-xs font-medium">{label}<input name={name} type={type} required={required} step={step} className={`${field} mt-1.5`}/></label>;
}

export function Phase2Workspace({ module }: { module: string }) {
  const [data, setData] = useState<Row>({}); const [clients, setClients] = useState<Row[]>([]); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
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
    try { await call(path, { method: "POST", body: JSON.stringify(payload) }); form.reset(); if (reload) await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save this record."); }
    finally { setBusy(false); }
  }
  async function act(path: string, method = "POST", body?: unknown) {
    setBusy(true); setError(""); try { await call(path, { method, body: body ? JSON.stringify(body) : undefined }); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "Could not complete the action."); } finally { setBusy(false); }
  }
  const items: Row[] = data.data ?? [];
  return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7">
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-[26px] font-semibold tracking-tight">{titles[module] ?? "Workspace"}</h1><p className="mt-1.5 text-sm" style={muted}>{descriptions[module]}</p></div><button className={secondary} onClick={() => void refresh().catch((e: Error) => setError(e.message))}><RefreshCw size={13}/> Refresh</button></div>
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

    {module === "attendance" && <>
      <div className="mb-4 flex flex-wrap gap-2"><button className={primary} disabled={busy} onClick={() => void act("/attendance/check-in")}><Check size={14}/> Check in</button><button className={secondary} disabled={busy} onClick={() => void act("/attendance/check-out")}><ClipboardList size={14}/> Check out</button></div>
      <section className={`${card} mb-5`}><h2 className="mb-3 text-sm font-semibold">Recent attendance</h2><Rows rows={items} columns={[["person","Team member",r=>r.employeeName],["date","Date",r=>r.workDate],["in","Check in",r=>r.checkIn?new Date(r.checkIn).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}):"—"],["out","Check out",r=>r.checkOut?new Date(r.checkOut).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}):"—"],["status","Status",r=>human(r.status)]]}/></section>
      <Form title="Request time off" busy={busy} onSubmit={(form)=>submit("/leave-requests",form)}><label className="text-xs font-medium">Leave type<select name="leaveTypeId" required className={`${field} mt-1.5`}><option value="">Choose a type</option>{(data.types ?? []).map((t: Row)=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><Input label="From" name="startDate" type="date" required/><Input label="To" name="endDate" type="date" required/></Form>
      <section className={card}><h2 className="mb-3 text-sm font-semibold">Leave requests</h2><Rows rows={data.requests ?? []} columns={[["person","Team member",r=>r.employeeName],["type","Type",r=>r.leaveType],["dates","Dates",r=>`${r.startDate} – ${r.endDate}`],["status","Status",r=>human(r.status)]]}/></section>
    </>}

    {module === "payroll" && <><div className="mb-4 grid gap-3 sm:grid-cols-3"><Metric label="Salary records" value={items.length}/><Metric label="Active monthly payroll" value={money(items.filter((r)=>!r.effectiveTo&&r.payFrequency==="monthly").reduce((n,r)=>n+r.amountPaise,0))} note="Based on current salary records"/><Metric label="Pay frequencies" value={new Set(items.map((r)=>r.payFrequency)).size}/></div><section className={card}><h2 className="mb-3 text-sm font-semibold">Current and past salary records</h2><Rows rows={items} columns={[["person","Employee",r=>r.employeeName],["code","ID",r=>r.employeeCode],["amount","Amount",r=>money(r.amountPaise)],["frequency","Frequency",r=>human(r.payFrequency)],["start","From",r=>r.effectiveFrom],["end","To",r=>r.effectiveTo??"Current"]]}/></section><p className="mt-3 text-xs" style={muted}>Payroll figures are internal records only. This workspace does not calculate statutory deductions or file payroll returns.</p></>}

    {module === "vendors" && <><Form title="Add a vendor" busy={busy} onSubmit={(form)=>submit("/vendors",form)}><Input label="Vendor name" name="name" required/><Input label="Email" name="email" type="email"/><Input label="GSTIN" name="gstin"/><Input label="Address" name="address"/></Form><section className={`${card} mb-5`}><h2 className="mb-3 text-sm font-semibold">Vendors</h2><Rows rows={items} columns={[["name","Name",r=>r.name],["email","Email",r=>r.email??"—"],["gstin","GSTIN",r=>r.gstin??"—"],["address","Address",r=>r.address??"—"]]}/></section><Form title="Create purchase order" busy={busy} onSubmit={(form)=>submit("/purchase-orders",form)}><label className="text-xs font-medium">Vendor<select required name="vendorId" className={`${field} mt-1.5`}><option value="">Choose vendor</option>{items.map((v)=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><Input label="Order number" name="orderNumber" required/><Input label="Total (₹)" name="totalPaise" type="number" step="0.01" required/></Form><section className={card}><h2 className="mb-3 text-sm font-semibold">Purchase orders</h2><Rows rows={data.purchaseOrders??[]} columns={[["number","Order",r=>r.orderNumber],["vendor","Vendor",r=>r.vendorName],["total","Total",r=>money(r.totalPaise)],["status","Status",r=>human(r.status)]]}/></section></>}

    {module === "inventory" && <><Form title="Add an item" busy={busy} onSubmit={(form)=>submit("/inventory",form)}><Input label="SKU" name="sku" required/><Input label="Item name" name="name" required/><Input label="Quantity" name="quantity" type="number" required/><Input label="Unit cost (₹)" name="unitCostPaise" type="number" step="0.01" required/></Form><section className={card}><h2 className="mb-3 text-sm font-semibold">Stock on hand</h2><Rows rows={items} columns={[["sku","SKU",r=>r.sku],["name","Item",r=>r.name],["quantity","Quantity",r=>String(r.quantity)],["unitCost","Unit cost",r=>money(r.unitCostPaise)],["value","Stock value",r=>money(r.quantity*r.unitCostPaise)]]}/></section></>}

    {module === "quotations" && <><Form title="New quotation" busy={busy} onSubmit={(form)=>submit("/quotations",form)}><label className="text-xs font-medium">Client<select name="clientId" required className={`${field} mt-1.5`}><option value="">Choose a client</option>{clients.map((c)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><Input label="Quote number" name="quoteNumber" required/><Input label="Total (₹)" name="totalPaise" type="number" step="0.01" required/><Input label="Expires" name="expiresAt" type="date"/></Form><section className={card}><h2 className="mb-3 text-sm font-semibold">Quotes</h2><Rows rows={items} columns={[["number","Quote",r=>r.quoteNumber],["client","Client",r=>r.clientName],["total","Total",r=>money(r.totalPaise)],["expires","Expires",r=>r.expiresAt??"—"],["status","Status",r=>human(r.status)]]}/></section></>}

    {module === "reports" && <><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Projects",data.projects],["Open tasks",data.openTasks],["Tasks completed",data.completedTasks],["Clients",data.clients],["Open invoices",data.openInvoices],["Receivables",money(data.receivablesPaise)],["Recorded expenses",money(data.expensesPaise)],["Calls in last 30 days",data.callsLast30Days]].map(([label,value])=><Metric key={String(label)} label={String(label)} value={String(value??0)}/>)}</div><p className="mt-4 text-xs" style={muted}>Live totals from current workspace records. Use Profit & loss for the detailed date-range finance report.</p></>}

    {module === "notifications" && <><div className="mb-4 flex items-center justify-between"><p className="text-sm" style={muted}>{data.unreadCount ?? 0} unread</p><button className={secondary} disabled={busy || !data.unreadCount} onClick={()=>void act("/notifications/read","PATCH")}><Check size={13}/> Mark all read</button></div><div className="space-y-2">{items.length ? items.map((n)=><article key={n.id} className={`${card} flex gap-3`}><Bell size={16} className="mt-1 shrink-0" style={{color:n.readAt?"var(--muted)":"var(--accent)"}}/><div className="min-w-0 flex-1"><p className="text-sm font-medium">{n.title}</p>{n.body&&<p className="mt-1 text-xs leading-5" style={muted}>{n.body}</p>}<p className="mt-2 text-[10px]" style={muted}>{n.createdAt?new Date(n.createdAt).toLocaleString():""}</p></div>{!n.readAt&&<span className="mt-1 h-2 w-2 rounded-full bg-[var(--accent)]"/>}</article>):<div className={`${card} py-10 text-center text-sm`} style={muted}>You’re all caught up.</div>}</div></>}
  </main>;
}
