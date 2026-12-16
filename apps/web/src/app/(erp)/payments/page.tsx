"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { createPaymentSchema, type CreatePaymentInput } from "@vallyron/shared";
import type { z } from "zod";
import { DataTable } from "@/components/data-table";
import { usePermission } from "@/lib/permissions";
type Payment = {
  id: string;
  clientId: string;
  clientName: string;
  receivedAt: string;
  amountPaise: number;
  method: string;
  reference: string | null;
};
type Page = { data: Payment[]; meta: { total: number } };
type Client = { id: string; name: string };
type Invoice = {
  id: string;
  clientId: string;
  invoiceNumber: string;
  totalPaise: number;
  paidPaise: number;
  status: string;
};
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const inr = (p: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    p / 100,
  );
const helper = createColumnHelper<Payment>();
export default function PaymentsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [clientId, setClientId] = useState("");
  const qc = useQueryClient();
  const canCreate = usePermission("payments", "create"),
    canExport = usePermission("payments", "export");
  const list = useQuery({
    queryKey: ["payments", page, search],
    queryFn: async () => {
      const r = await fetch(`${api}/payments?page=${page}&pageSize=20`, { credentials: "include" });
      if (!r.ok) throw Error();
      return (await r.json()) as Page;
    },
  });
  const clients = useQuery({
    queryKey: ["payment-clients"],
    queryFn: async () => {
      const r = await fetch(`${api}/clients?page=1&pageSize=100`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: Client[] }).data;
    },
  });
  const invoices = useQuery({
    queryKey: ["payment-invoices"],
    queryFn: async () => {
      const r = await fetch(`${api}/invoices?page=1&pageSize=100`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: Invoice[] }).data;
    },
  });
  const form = useForm<z.input<typeof createPaymentSchema>, unknown, CreatePaymentInput>({
    resolver: zodResolver(createPaymentSchema),
    defaultValues: {
      clientId: "",
      receivedAt: new Date(),
      amountPaise: 0,
      method: "bank_transfer",
      reference: "",
      allocations: [],
    },
  });
  const save = useMutation({
    mutationFn: async (v: CreatePaymentInput) => {
      const r = await fetch(`${api}/payments`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!r.ok) throw Error();
      return r.json();
    },
    onSuccess: () => {
      setOpen(false);
      form.reset();
      setClientId("");
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["pnl"] });
    },
  });
  const cols = [
    helper.accessor("reference", {
      header: "Reference",
      cell: (x) => <span className="font-medium">{x.getValue() || "—"}</span>,
    }),
    helper.accessor("clientName", { header: "Client" }),
    helper.accessor("receivedAt", {
      header: "Received",
      cell: (x) =>
        new Date(x.getValue()).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
    }),
    helper.accessor("method", {
      filterFn: "equalsString",
      header: "Method",
      cell: (x) => <span className="capitalize">{x.getValue().replaceAll("_", " ")}</span>,
    }),
    helper.accessor("amountPaise", {
      header: "Amount",
      cell: (x) => <span className="font-semibold">{inr(x.getValue())}</span>,
    }),
  ];
  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
            Finance
          </p>
          <h1 className="text-[28px] font-semibold tracking-tight">Payments</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Match receipts to invoices and keep balances current.
          </p>
        </div>
        {canCreate && (
          <button
            onClick={() => setOpen(true)}
            className="flex h-10 items-center gap-2 rounded-lg px-3 text-xs font-medium text-white"
            style={{ background: "var(--accent)" }}
          >
            <Plus size={15} />
            Record payment
          </button>
        )}
      </div>
      <DataTable
        data={list.data?.data ?? []}
        columns={cols}
        page={page}
        pageSize={20}
        total={list.data?.meta.total ?? 0}
        onPageChange={setPage}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search payments..."
        canExport={canExport}
        filters={[
          {
            id: "method",
            label: "method",
            options: ["bank_transfer", "upi", "cash", "cheque", "card", "other"].map((value) => ({
              label: value.replaceAll("_", " "),
              value,
            })),
          },
        ]}
      />
      {!list.data?.data.length && !list.isLoading && (
        <div className="surface -mt-1 border-t-0 p-8 text-center text-xs" style={{ color: "var(--muted)" }}>
          Received payments will show up here.
        </div>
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
              initial={{ x: 480 }}
              animate={{ x: 0 }}
              exit={{ x: 480 }}
              className="h-full w-full max-w-[500px] overflow-y-auto bg-[var(--panel)] p-6 shadow-2xl"
            >
              <div className="flex justify-between">
                <div>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Finance
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">Record payment</h2>
                </div>
                <button onClick={() => setOpen(false)}>
                  <X size={17} />
                </button>
              </div>
              <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="mt-7 space-y-4">
                <label className="block text-xs font-medium">
                  Client
                  <select
                    {...form.register("clientId")}
                    onChange={(e) => {
                      setClientId(e.target.value);
                      form.setValue("clientId", e.target.value);
                      form.setValue("allocations", []);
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
                <label className="block text-xs font-medium">
                  Invoice (optional)
                  <select
                    value={form.watch("allocations")?.[0]?.invoiceId ?? ""}
                    onChange={(e) => {
                      const inv = invoices.data?.find((x) => x.id === e.target.value);
                      form.setValue("allocations", inv ? [{ invoiceId: inv.id, amountPaise: 0 }] : []);
                    }}
                    className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <option value="">Unallocated / on account</option>
                    {invoices.data
                      ?.filter(
                        (i) => i.clientId === clientId && !["paid", "draft", "void"].includes(i.status),
                      )
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.invoiceNumber} · balance {inr(i.totalPaise - i.paidPaise)}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="block text-xs font-medium">
                  Received date
                  <input
                    type="date"
                    {...form.register("receivedAt", { valueAsDate: true })}
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
                <label className="block text-xs font-medium">
                  Amount received (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    {...form.register("amountPaise", { setValueAs: (v) => Math.round(Number(v) * 100) })}
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
                {form.watch("allocations")?.[0] && (
                  <label className="block text-xs font-medium">
                    Apply to invoice (₹)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={(form.watch("allocations")?.[0]?.amountPaise ?? 0 / 100) || ""}
                      onChange={(e) =>
                        form.setValue("allocations", [
                          {
                            ...form.watch("allocations")?.[0]!,
                            amountPaise: Math.round(Number(e.target.value) * 100),
                          },
                        ])
                      }
                      className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    />
                    <small className="mt-1 block font-normal" style={{ color: "var(--muted)" }}>
                      Enter an amount up to the invoice’s remaining balance.
                    </small>
                  </label>
                )}
                <label className="block text-xs font-medium">
                  Payment method
                  <select
                    {...form.register("method")}
                    className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  >
                    {[
                      ["bank_transfer", "Bank transfer"],
                      ["upi", "UPI"],
                      ["cash", "Cash"],
                      ["cheque", "Cheque"],
                      ["card", "Card"],
                      ["other", "Other"],
                    ].map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium">
                  Reference
                  <input
                    {...form.register("reference")}
                    placeholder="Transaction or cheque number"
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
                {save.isError && (
                  <p className="text-xs text-rose-600">
                    Couldn’t save payment. Check that the amount does not exceed the invoice balance.
                  </p>
                )}
                <div
                  className="sticky bottom-0 -mx-6 mt-8 flex justify-end gap-2 border-t bg-[var(--panel)] px-6 py-4"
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
                    className="rounded-lg px-4 py-2 text-xs text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    {save.isPending ? "Saving…" : "Save payment"}
                  </button>
                </div>
              </form>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
