"use client";
import { API_BASE_URL } from "@/lib/api-url";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Download, Paperclip, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { createExpenseSchema, type CreateExpenseInput } from "@vallyron/shared";
import type { z } from "zod";
import { RowActions } from "@/components/row-actions";
import { DataTable } from "@/components/data-table";
import { usePermission } from "@/lib/permissions";
type Expense = {
  id: string;
  categoryId: string;
  categoryName: string;
  vendorName: string | null;
  incurredAt: string;
  description: string;
  amountPaise: number;
  taxPaise: number;
  status: string;
  receiptAssetId: string | null;
};
type Page = { data: Expense[]; meta: { total: number } };
const api = API_BASE_URL;
const inr = (p: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    p / 100,
  );
const helper = createColumnHelper<Expense>();
export default function ExpensesPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseNotice, setExpenseNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<string | null>(null);
  const qc = useQueryClient();
  const canCreate = usePermission("expenses", "create"),
    canExport = usePermission("expenses", "export"),
    canEdit = usePermission("expenses", "edit"),
    canDelete = usePermission("expenses", "delete");
  const list = useQuery({
    queryKey: ["expenses", page, search],
    queryFn: async ({ signal }) => {
      const r = await fetch(`${api}/expenses?page=${page}&pageSize=20&search=${encodeURIComponent(search)}`, { credentials: "include", signal });
      if (!r.ok) throw Error();
      return (await r.json()) as Page;
    },
  });
  const categories = useQuery({
    queryKey: ["expense-categories"],
    queryFn: async () => {
      const r = await fetch(`${api}/expenses/categories`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: { id: string; name: string }[] }).data;
    },
  });
  const form = useForm<z.input<typeof createExpenseSchema>, unknown, CreateExpenseInput>({
    resolver: zodResolver(createExpenseSchema),
    defaultValues: {
      categoryId: "",
      vendorName: "",
      incurredAt: new Date(),
      description: "",
      amountPaise: 0,
      taxPaise: 0,
    },
  });
  const save = useMutation({
    mutationFn: async (v: CreateExpenseInput) => {
      const r = await fetch(`${api}/expenses`, {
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
      void qc.invalidateQueries({ queryKey: ["expenses"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["pnl"] });
    },
  });
  const changeExpense = useMutation({
    mutationFn: async ({ id, values }: { id: string; values?: object }) => {
      const response = await fetch(`${api}/expenses/${id}`, {
        method: values ? "PATCH" : "DELETE", credentials: "include",
        ...(values ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) } : {}),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error?.message ?? "Could not update the expense.");
      }
    },
    onSuccess: (_, { values }) => {
      setEditingExpense(null);
      setExpenseNotice(values ? "Expense updated." : "Expense deleted.");
      for (const key of ["expenses", "dashboard", "pnl"]) void qc.invalidateQueries({ queryKey: [key] });
    },
  });
  const cols = [
    helper.accessor("description", {
      header: "Expense",
      cell: (x) => (
        <div>
          <p className="font-medium">{x.getValue()}</p>
          <p className="mt-1 text-[10px]" style={{ color: "var(--muted)" }}>
            {x.row.original.vendorName || "—"}
          </p>
        </div>
      ),
    }),
    helper.accessor("categoryName", { header: "Category" }),
    helper.accessor("incurredAt", {
      header: "Date",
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
        <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] capitalize text-emerald-700">
          {x.getValue()}
        </span>
      ),
    }),
    helper.accessor("amountPaise", {
      header: "Amount",
      cell: (x) => <span className="font-semibold">{inr(x.getValue())}</span>,
    }),
    helper.display({
      id: "actions",
      header: "",
      cell: ({ row }) => <RowActions label={`Actions for ${row.original.description}`} actions={[
        ...(canEdit ? [{ label: "Edit", run: () => {
          setExpenseNotice(""); changeExpense.reset(); setEditingExpense(row.original);
        } }] : []),
        ...(canDelete ? [{ label: "Delete", destructive: true, run: () => {
          if (window.confirm(`Delete the expense “${row.original.description}”?`)) {
            setExpenseNotice("");
            changeExpense.mutate({ id: row.original.id });
          }
        } }] : []),
      ]} />,
    }),
    helper.display({
      id: "receipt",
      header: "Receipt",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          {row.original.receiptAssetId && (
            <button
              type="button"
              className="flex items-center gap-1 text-xs"
              style={{ color: "var(--accent)" }}
              onClick={async () => {
                const response = await fetch(`${api}/files/${row.original.receiptAssetId}`, {
                  credentials: "include",
                });
                if (!response.ok) return;
                const url = URL.createObjectURL(await response.blob());
                const link = document.createElement("a");
                link.href = url;
                link.download = "expense-receipt";
                link.click();
                URL.revokeObjectURL(url);
              }}
            >
              <Download size={13} /> View
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              aria-label="Attach receipt"
              className="rounded-md p-1.5 hover:bg-black/5"
              onClick={() => {
                uploadTarget.current = row.original.id;
                uploadRef.current?.click();
              }}
            >
              <Paperclip size={14} />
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
          <h1 className="text-[28px] font-semibold tracking-tight">Expenses</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Capture spend as it happens, with receipts and categories.
          </p>
        </div>
        {canCreate && (
          <button
            onClick={() => setOpen(true)}
            className="flex h-10 items-center gap-2 rounded-lg px-3 text-xs font-medium text-white"
            style={{ background: "var(--accent)" }}
          >
            <Plus size={15} />
            Record expense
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
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search expenses..."
        canExport={canExport}
        filters={[
          {
            id: "status",
            label: "status",
            options: ["pending", "approved", "rejected", "paid"].map((value) => ({ label: value, value })),
          },
        ]}
      />
      <input
        ref={uploadRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          const id = uploadTarget.current;
          event.target.value = "";
          if (!file || !id) return;
          setUploading(id);
          setUploadError("");
          try {
            const body = new FormData();
            body.append("file", file);
            const response = await fetch(`${api}/expenses/${id}/receipt`, {
              method: "POST",
              credentials: "include",
              body,
            });
            if (!response.ok) throw new Error("Receipt upload failed. Use a PDF, JPEG or PNG under 10 MB.");
            await qc.invalidateQueries({ queryKey: ["expenses"] });
          } catch (error) {
            setUploadError(error instanceof Error ? error.message : "Receipt upload failed");
          } finally {
            setUploading(null);
          }
        }}
      />
      {uploading && (
        <p className="mt-3 text-xs" style={{ color: "var(--muted)" }}>
          Uploading receipt…
        </p>
      )}
      {expenseNotice && <p role="status" className="mb-3 text-sm">{expenseNotice}</p>}
      {changeExpense.error && <p role="alert" className="mb-3 text-sm text-rose-600">{changeExpense.error.message}</p>}
      {editingExpense && <form key={editingExpense.id} className="surface mb-4 space-y-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const vendorName = String(form.get("vendorName") ?? "").trim();
          changeExpense.mutate({ id: editingExpense.id, values: {
            categoryId: form.get("categoryId"), incurredAt: form.get("incurredAt"),
            description: form.get("description"), vendorName: vendorName || undefined,
            amountPaise: Math.round(Number(form.get("amount")) * 100),
            taxPaise: Math.round(Number(form.get("tax")) * 100),
          } });
        }}>
        <h2 className="text-sm font-semibold">Edit expense</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">Description<input className="block w-full rounded border p-2" name="description" required minLength={2} maxLength={500} defaultValue={editingExpense.description} /></label>
          <label className="text-sm">Vendor<input className="block w-full rounded border p-2" name="vendorName" maxLength={200} defaultValue={editingExpense.vendorName ?? ""} /></label>
          <label className="text-sm">Category<select className="block w-full rounded border p-2" name="categoryId" required defaultValue={editingExpense.categoryId}>
            {!(categories.data ?? []).some((item) => item.id === editingExpense.categoryId) &&
              <option value={editingExpense.categoryId}>{editingExpense.categoryName}</option>}
            {(categories.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label className="text-sm">Date<input className="block w-full rounded border p-2" name="incurredAt" type="date" required defaultValue={editingExpense.incurredAt.slice(0, 10)} /></label>
          <label className="text-sm">Amount (₹)<input className="block w-full rounded border p-2" name="amount" type="number" required min="0.01" step="0.01" defaultValue={(editingExpense.amountPaise / 100).toFixed(2)} /></label>
          <label className="text-sm">Tax (₹)<input className="block w-full rounded border p-2" name="tax" type="number" required min="0" step="0.01" defaultValue={(editingExpense.taxPaise / 100).toFixed(2)} /></label>
        </div>
        <div className="flex gap-2">
          <button disabled={changeExpense.isPending} className="rounded bg-[var(--accent)] px-3 py-2 text-sm text-white">Save changes</button>
          <button type="button" onClick={() => setEditingExpense(null)} className="rounded border px-3 py-2 text-sm">Cancel</button>
        </div>
      </form>}
      {uploadError && (
        <p role="alert" className="mt-3 text-xs text-rose-600">
          {uploadError}
        </p>
      )}
      {!list.data?.data.length && !list.isLoading && (
        <div className="surface -mt-1 border-t-0 p-8 text-center text-xs" style={{ color: "var(--muted)" }}>
          Expense records will appear here as your team logs them.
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
                  <h2 className="mt-1 text-xl font-semibold">Record expense</h2>
                </div>
                <button onClick={() => setOpen(false)}>
                  <X size={17} />
                </button>
              </div>
              <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="mt-7 space-y-4">
                <label className="block text-xs font-medium">
                  Description
                  <input
                    {...form.register("description")}
                    placeholder="e.g. Monthly cloud hosting"
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                  {form.formState.errors.description && (
                    <small className="text-rose-600">{form.formState.errors.description.message}</small>
                  )}
                </label>
                <label className="block text-xs font-medium">
                  Category
                  <select
                    {...form.register("categoryId")}
                    className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <option value="">Choose category</option>
                    {categories.data?.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium">
                  Vendor
                  <input
                    {...form.register("vendorName")}
                    placeholder="Payee or supplier"
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
                <label className="block text-xs font-medium">
                  Date
                  <div className="relative mt-2">
                    <CalendarDays
                      size={15}
                      className="absolute left-3 top-3"
                      style={{ color: "var(--muted)" }}
                    />
                    <input
                      type="date"
                      {...form.register("incurredAt", { valueAsDate: true })}
                      defaultValue={new Date().toISOString().slice(0, 10)}
                      className="h-10 w-full rounded-lg border bg-transparent pl-9 pr-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    />
                  </div>
                </label>
                <label className="block text-xs font-medium">
                  Amount (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    {...form.register("amountPaise", { setValueAs: (v) => Math.round(Number(v) * 100) })}
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                  {form.formState.errors.amountPaise && (
                    <small className="text-rose-600">Enter an amount greater than ₹0</small>
                  )}
                </label>
                <label className="block text-xs font-medium">
                  Tax amount (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    {...form.register("taxPaise", { setValueAs: (v) => Math.round(Number(v) * 100) })}
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
                <div
                  className="rounded-lg p-3 text-[11px]"
                  style={{ background: "var(--bg)", color: "var(--muted)" }}
                >
                  Attach a PDF, JPEG or PNG receipt from the expense row after saving. Receipts are private
                  and limited to 10 MB.
                </div>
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
                    className="rounded-lg px-4 py-2 text-xs font-medium text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    {save.isPending ? "Saving…" : "Save expense"}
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
