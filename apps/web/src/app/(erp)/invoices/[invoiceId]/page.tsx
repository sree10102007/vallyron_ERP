"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Download, Pencil } from "lucide-react";
import { downloadQueuedPdf } from "@/lib/download";
import { usePermission } from "@/lib/permissions";
import { DraftInvoiceEditor } from "./draft-invoice-editor";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value / 100);
const date = (value: string | Date) => new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export default function InvoiceDetailPage() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const canExport = usePermission("invoices", "export");
  const canEdit = usePermission("invoices", "edit");
  const [editing, setEditing] = useState(false);
  const invoice = useQuery({
    queryKey: ["invoice", invoiceId],
    queryFn: async () => {
      const response = await fetch(`${api}/invoices/${invoiceId}`, { credentials: "include" });
      if (!response.ok) throw new Error("Invoice could not be loaded");
      return (await response.json()).data as any;
    },
  });
  if (invoice.isLoading) return <p className="p-6 text-sm" style={{ color: "var(--muted)" }}>Loading invoice…</p>;
  if (invoice.isError || !invoice.data) return <div className="surface p-8 text-sm">The invoice is unavailable or you do not have access to it.</div>;
  const data = invoice.data;
  const balance = data.totalPaise - data.paidPaise;
  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><Link href="/invoices" className="inline-flex items-center gap-1 text-xs" style={{ color: "var(--accent)" }}><ArrowLeft size={14}/> Invoices</Link><h1 className="mt-3 text-2xl font-semibold">{data.invoiceNumber}</h1><p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>{data.clientName} · Due {date(data.dueDate)}</p></div>
      <div className="flex gap-2">{canEdit && data.status === "draft" && data.paidPaise === 0 && <button onClick={() => setEditing(true)} className="flex h-10 items-center gap-2 rounded-lg border px-3 text-xs" style={{ borderColor: "var(--line)" }}><Pencil size={14}/> Edit draft</button>}{canExport && <button onClick={() => void downloadQueuedPdf(`/invoices/${data.id}/pdf`, {}, `${data.invoiceNumber}.pdf`)} className="flex h-10 items-center gap-2 rounded-lg border px-3 text-xs" style={{ borderColor: "var(--line)" }}><Download size={14}/> PDF</button>}</div>
    </div>
    <div className="grid gap-3 sm:grid-cols-3"><Metric label="Invoice total" value={money(data.totalPaise)}/><Metric label="Paid" value={money(data.paidPaise)}/><Metric label="Balance" value={money(balance)}/></div>
    <section className="surface overflow-hidden"><div className="border-b p-4 font-semibold" style={{ borderColor: "var(--line)" }}>Line items</div><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr style={{ color: "var(--muted)" }}><th className="p-4">Description</th><th>Qty</th><th>Rate</th><th>Discount</th><th>Tax</th><th className="p-4 text-right">Total</th></tr></thead><tbody>{data.lines.map((line: any) => <tr key={line.id} className="border-t" style={{ borderColor: "var(--line)" }}><td className="p-4">{line.description}</td><td>{line.quantityMilli / 1000}</td><td>{money(line.unitPricePaise)}</td><td>{money(line.discountPaise)}</td><td>{line.taxRateBps / 100}%</td><td className="p-4 text-right font-medium">{money(line.lineTotalPaise)}</td></tr>)}</tbody></table></div></section>
    <section className="surface overflow-hidden"><div className="border-b p-4 font-semibold" style={{ borderColor: "var(--line)" }}>Payment allocations</div>{data.allocations.length ? <div className="divide-y" style={{ borderColor: "var(--line)" }}>{data.allocations.map((item: any) => <div className="flex justify-between p-4 text-xs" key={item.id}><span>{date(item.receivedAt)} · {item.reference || item.method.replaceAll("_", " ")}</span><strong>{money(item.amountPaise)}</strong></div>)}</div> : <p className="p-5 text-xs" style={{ color: "var(--muted)" }}>No payments have been allocated to this invoice.</p>}</section>
    <section className="surface overflow-hidden"><div className="border-b p-4 font-semibold" style={{ borderColor: "var(--line)" }}>Activity</div>{data.audit.length ? <div className="divide-y" style={{ borderColor: "var(--line)" }}>{data.audit.map((item: any) => <div className="p-4 text-xs" key={item.id}><p>{item.summary}</p><p className="mt-1" style={{ color: "var(--muted)" }}>{item.actorName || "System"} · {new Date(item.createdAt).toLocaleString("en-IN")}</p></div>)}</div> : <p className="p-5 text-xs" style={{ color: "var(--muted)" }}>No recorded activity.</p>}</section>
    {editing && <DraftInvoiceEditor invoice={data} onClose={() => setEditing(false)} />}
  </div>;
}
function Metric({ label, value }: { label: string; value: string }) { return <div className="surface p-4"><p className="text-xs" style={{ color: "var(--muted)" }}>{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></div>; }
