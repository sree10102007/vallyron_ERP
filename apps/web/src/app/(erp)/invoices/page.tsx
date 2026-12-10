"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Plus, Send, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { createInvoiceSchema, type CreateInvoiceInput } from "@vallyron/shared";
import type { z } from "zod";
import { DataTable } from "@/components/data-table";
import { usePermission } from "@/lib/permissions";
import { downloadQueuedPdf } from "@/lib/download";
type Invoice = {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  issueDate: string;
  dueDate: string;
  status: string;
  totalPaise: number;
  paidPaise: number;
};
type Page = { data: Invoice[]; meta: { total: number } };
type Client = { id: string; name: string; gstin: string | null };
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const inr = (p: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    p / 100,
  );
const helper = createColumnHelper<Invoice>();
export default function InvoicesPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState("");
  const qc = useQueryClient();
  const canCreate = usePermission("invoices", "create"),
    canEdit = usePermission("invoices", "edit"),
    canDelete = usePermission("invoices", "delete"),
    canExport = usePermission("invoices", "export");
  const q = useQuery({
    queryKey: ["invoices", page, search],
    queryFn: async () => {
      const r = await fetch(`${api}/invoices?page=${page}&pageSize=20&search=${encodeURIComponent(search)}`, {
        credentials: "include",
      });
      if (!r.ok) throw Error();
      return (await r.json()) as Page;
    },
  });
  const clients = useQuery({
    queryKey: ["invoice-clients"],
    queryFn: async () => {
      const r = await fetch(`${api}/clients?page=1&pageSize=100`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: Client[] }).data;
    },
  });
  const form = useForm<z.input<typeof createInvoiceSchema>, unknown, CreateInvoiceInput>({
    resolver: zodResolver(createInvoiceSchema),
    defaultValues: {
      clientId: "",
      issueDate: new Date(),
      dueDate: new Date(Date.now() + 30 * 86400000),
      placeOfSupply: "29",
      discountPaise: 0,
      lines: [{ description: "", quantity: 1, unitPricePaise: 0, discountPaise: 0, taxRateBps: 1800 }],
    },
  });
  const fields = useFieldArray({ control: form.control, name: "lines" });
  const save = useMutation({
    mutationFn: async (input: CreateInvoiceInput) => {
      const r = await fetch(`${api}/invoices`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!r.ok) throw Error();
      return await r.json();
    },
    onSuccess: () => {
      setOpen(false);
      form.reset();
      setToast("Draft invoice created");
      void qc.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: () => setToast("Could not create invoice. Check its details and try again."),
  });
  const send = useMutation({
    mutationFn: async (id: string) => {
      const r = await fetch(`${api}/invoices/${id}/send`, { method: "POST", credentials: "include" });
      if (!r.ok) throw Error();
      return r.json();
    },
    onSuccess: () => {
      setToast("Invoice issued");
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["pnl"] });
    },
  });
  const voidInvoice = useMutation({
    mutationFn: async (id: string) => {
      const r = await fetch(`${api}/invoices/${id}/void`, { method: "POST", credentials: "include" });
      if (!r.ok) throw Error();
      return r.json();
    },
    onSuccess: () => {
      setToast("Invoice voided");
      void qc.invalidateQueries({ queryKey: ["invoices"] });
    },
  });
  const cols = [
    helper.accessor("invoiceNumber", {
      header: "Invoice",
      cell: (x) => (
        <Link href={`/invoices/${x.row.original.id}`} className="font-medium hover:text-[var(--accent)]">
          {x.getValue()}
          <small className="mt-1 block font-normal" style={{ color: "var(--muted)" }}>
            {x.row.original.clientName}
          </small>
        </Link>
      ),
    }),
    helper.accessor("issueDate", {
      header: "Issued",
      cell: (x) =>
        new Date(x.getValue()).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
    }),
    helper.accessor("dueDate", {
      header: "Due date",
      cell: (x) =>
        new Date(x.getValue()).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
    }),
    helper.accessor("status", {
      filterFn: "equalsString",
      header: "Status",
      cell: (x) => (
        <span
          className="rounded-full px-2 py-1 text-[10px] capitalize"
          style={{
            background:
              x.getValue() === "paid"
                ? "#e8f7f1"
                : x.getValue() === "overdue"
                  ? "#fff0ed"
                  : x.getValue() === "draft"
                    ? "var(--bg)"
                    : "#f1f0ff",
            color:
              x.getValue() === "paid"
                ? "#178461"
                : x.getValue() === "overdue"
                  ? "#c55043"
                  : x.getValue() === "draft"
                    ? "var(--muted)"
                    : "#675cf5",
          }}
        >
          {x.getValue().replaceAll("_", " ")}
        </span>
      ),
    }),
    helper.accessor("totalPaise", {
      header: "Total",
      cell: (x) => <span className="font-semibold">{inr(x.getValue())}</span>,
    }),
    helper.display({
      id: "actions",
      header: "",
      cell: (x) => (
        <div className="flex gap-2">
          {canEdit && x.row.original.status === "draft" && (
            <button
              onClick={() => send.mutate(x.row.original.id)}
              title="Issue invoice"
              className="text-[11px]"
              style={{ color: "var(--accent)" }}
            >
              <Send size={14} />
            </button>
          )}
          {canDelete && ["draft", "sent", "overdue"].includes(x.row.original.status) && (
            <button
              onClick={() => voidInvoice.mutate(x.row.original.id)}
              className="text-[11px] text-rose-500"
            >
              Void
            </button>
          )}
          {canExport && (
            <button
              title="Download PDF"
              onClick={() =>
                void downloadQueuedPdf(
                  `/invoices/${x.row.original.id}/pdf`,
                  {},
                  `${x.row.original.invoiceNumber}.pdf`,
                ).catch(() => setToast("Invoice PDF export failed"))
              }
              className="text-[11px]"
              style={{ color: "var(--accent)" }}
            >
              <Download size={14} />
            </button>
          )}
        </div>
      ),
    }),
  ];
  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
            Finance
          </p>
          <h1 className="text-[28px] font-semibold tracking-tight">Invoices</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Create, issue and track every client invoice.
          </p>
        </div>
        {canCreate && (
          <button
            onClick={() => setOpen(true)}
            className="flex h-10 items-center gap-2 rounded-lg px-3.5 text-xs font-medium text-white"
            style={{ background: "var(--accent)" }}
          >
            <Plus size={15} />
            New invoice
          </button>
        )}
      </div>
      {q.isError ? (
        <div className="surface p-10 text-center text-sm">
          Couldn’t load invoices. Check API access and try again.
        </div>
      ) : (
        <DataTable
          data={q.data?.data ?? []}
          columns={cols}
          page={page}
          pageSize={20}
          total={q.data?.meta.total ?? 0}
          onPageChange={setPage}
          onSearch={(v) => {
            setSearch(v);
            setPage(1);
          }}
          searchPlaceholder="Search invoice number..."
          canExport={canExport}
          filters={[
            {
              id: "status",
              label: "status",
              options: ["draft", "sent", "paid", "partially_paid", "overdue", "void"].map((value) => ({
                label: value.replaceAll("_", " "),
                value,
              })),
            },
          ]}
        />
      )}
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 flex justify-end bg-black/30"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <motion.section
              initial={{ x: 640 }}
              animate={{ x: 0 }}
              exit={{ x: 640 }}
              transition={{ type: "spring", damping: 30, stiffness: 280 }}
              className="h-full w-full max-w-[680px] overflow-y-auto bg-[var(--panel)] p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Finance / Invoices
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">Create invoice</h2>
                  <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                    Save as a draft, then issue it when you’re ready.
                  </p>
                </div>
                <button onClick={() => setOpen(false)}>
                  <X size={17} />
                </button>
              </div>
              <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="mt-6 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-medium">
                    Client
                    <select
                      {...form.register("clientId")}
                      onChange={(e) => {
                        const client = clients.data?.find((x) => x.id === e.target.value);
                        form.setValue("clientId", e.target.value);
                        if (client?.gstin) form.setValue("placeOfSupply", client.gstin.slice(0, 2));
                      }}
                      className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <option value="">Choose client</option>
                      {clients.data?.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium">
                    Place of supply
                    <select
                      {...form.register("placeOfSupply")}
                      className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    >
                      {[
                        ["29", "Karnataka"],
                        ["27", "Maharashtra"],
                        ["07", "Delhi"],
                        ["36", "Telangana"],
                        ["33", "Tamil Nadu"],
                        ["24", "Gujarat"],
                        ["09", "Uttar Pradesh"],
                      ].map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium">
                    Issue date
                    <input
                      type="date"
                      {...form.register("issueDate", { valueAsDate: true })}
                      className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Due date
                    <input
                      type="date"
                      {...form.register("dueDate", { valueAsDate: true })}
                      className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    />
                  </label>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold">Line items</h3>
                    <button
                      type="button"
                      onClick={() =>
                        fields.append({
                          description: "",
                          quantity: 1,
                          unitPricePaise: 0,
                          discountPaise: 0,
                          taxRateBps: 1800,
                        })
                      }
                      className="text-[11px]"
                      style={{ color: "var(--accent)" }}
                    >
                      + Add line
                    </button>
                  </div>
                  <div className="space-y-3">
                    {fields.fields.map((field, i) => (
                      <div
                        key={field.id}
                        className="rounded-xl border p-3"
                        style={{ borderColor: "var(--line)" }}
                      >
                        <div className="flex items-start gap-2">
                          <label className="flex-1 text-[10px]" style={{ color: "var(--muted)" }}>
                            Description
                            <input
                              {...form.register(`lines.${i}.description`)}
                              placeholder="Product or service"
                              className="mt-1 h-9 w-full rounded-md border bg-transparent px-2 text-xs text-[var(--text)]"
                              style={{ borderColor: "var(--line)" }}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={fields.fields.length === 1}
                            onClick={() => fields.remove(i)}
                            className="mt-5 p-1 text-rose-500 disabled:opacity-30"
                          >
                            <X size={14} />
                          </button>
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-2">
                          <label className="text-[10px]" style={{ color: "var(--muted)" }}>
                            Qty
                            <input
                              type="number"
                              min="0.001"
                              step="0.001"
                              {...form.register(`lines.${i}.quantity`, { valueAsNumber: true })}
                              className="mt-1 h-9 w-full rounded-md border bg-transparent px-2 text-xs text-[var(--text)]"
                              style={{ borderColor: "var(--line)" }}
                            />
                          </label>
                          <label className="text-[10px]" style={{ color: "var(--muted)" }}>
                            Unit price (₹)
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              {...form.register(`lines.${i}.unitPricePaise`, {
                                setValueAs: (v) => Math.round(Number(v) * 100),
                              })}
                              className="mt-1 h-9 w-full rounded-md border bg-transparent px-2 text-xs text-[var(--text)]"
                              style={{ borderColor: "var(--line)" }}
                            />
                          </label>
                          <label className="text-[10px]" style={{ color: "var(--muted)" }}>
                            GST (%)
                            <select
                              {...form.register(`lines.${i}.taxRateBps`, { setValueAs: (v) => Number(v) })}
                              defaultValue={1800}
                              className="mt-1 h-9 w-full rounded-md border bg-[var(--panel)] px-2 text-xs text-[var(--text)]"
                              style={{ borderColor: "var(--line)" }}
                            >
                              <option value={0}>0%</option>
                              <option value={500}>5%</option>
                              <option value={1200}>12%</option>
                              <option value={1800}>18%</option>
                              <option value={2800}>28%</option>
                            </select>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <label className="block text-xs font-medium">
                  Invoice discount (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    {...form.register("discountPaise", { setValueAs: (v) => Math.round(Number(v) * 100) })}
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
                <div
                  className="rounded-lg p-3 text-[11px] leading-5"
                  style={{ background: "var(--bg)", color: "var(--muted)" }}
                >
                  GST is split into CGST + SGST for Karnataka supply, or charged as IGST for other states. Tax
                  and totals are saved in paise using the rates selected above.
                </div>
                {save.isError && (
                  <p className="text-xs text-rose-600">
                    Could not save this invoice. Check all line items and dates.
                  </p>
                )}
                <div
                  className="sticky bottom-0 -mx-6 mt-7 flex justify-end gap-2 border-t bg-[var(--panel)] px-6 py-4"
                  style={{ borderColor: "var(--line)" }}
                >
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg border px-4 py-2 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  >
                    Cancel
                  </button>
                  <button
                    disabled={save.isPending}
                    className="rounded-lg px-4 py-2 text-xs font-medium text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    {save.isPending ? "Saving…" : "Save draft"}
                  </button>
                </div>
              </form>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
      {toast && (
        <div className="fixed bottom-5 right-5 z-[70] rounded-lg bg-slate-900 px-4 py-3 text-xs text-white">
          {toast}
          <button className="ml-3" onClick={() => setToast("")}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
