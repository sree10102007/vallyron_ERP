"use client";
import { API_BASE_URL } from "@/lib/api-url";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { AnimatePresence, motion } from "framer-motion";
import { Building2, ChevronRight, Plus, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { createClientSchema, type CreateClientInput } from "@vallyron/shared";
import type { z } from "zod";
import { RowActions } from "@/components/row-actions";
import { DataTable } from "@/components/data-table";
import { usePermission } from "@/lib/permissions";

type Client = {
  id: string;
  name: string;
  status: "lead" | "active" | "inactive";
  industry: string | null;
  ownerId: string | null;
  ownerName: string | null;
  email: string | null;
  gstin: string | null;
  createdAt: string;
  totalBilledPaise: number;
};
type Page = { data: Client[]; meta: { page: number; pageSize: number; total: number } };
const api = API_BASE_URL;
const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    paise / 100,
  );
const helper = createColumnHelper<Client>();
export default function ClientsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [toast, setToast] = useState("");
  const queryClient = useQueryClient();
  const canCreate = usePermission("clients", "create"),
    canEdit = usePermission("clients", "edit"),
    canDelete = usePermission("clients", "delete"),
    canExport = usePermission("clients", "export");
  const list = useQuery({
    queryKey: ["clients", page, search],
    queryFn: async () => {
      const res = await fetch(
        `${api}/clients?page=${page}&pageSize=20&search=${encodeURIComponent(search)}`,
        { credentials: "include" },
      );
      if (!res.ok) throw new Error("Could not load clients");
      return (await res.json()) as Page;
    },
  });
  const form = useForm<z.input<typeof createClientSchema>, unknown, CreateClientInput>({
    resolver: zodResolver(createClientSchema),
    defaultValues: {
      name: "",
      status: "lead",
      industry: "",
      gstin: "",
      pan: "",
      email: "",
      phone: "",
      billingAddress: "",
    },
  });
  const save = useMutation({
    mutationFn: async (input: CreateClientInput) => {
      const res = await fetch(editing ? `${api}/clients/${editing.id}` : `${api}/clients`, {
        method: editing ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error("Could not save client");
      return await res.json();
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: ["clients"] });
      const key = ["clients", page, search];
      const previous = queryClient.getQueryData<Page>(key);
      if (!editing && previous)
        queryClient.setQueryData<Page>(key, {
          ...previous,
          data: [
            {
              id: crypto.randomUUID(),
              name: input.name,
              status: input.status,
              industry: input.industry ?? null,
              ownerId: input.ownerId ?? null,
              ownerName: null,
              email: input.email ?? null,
              gstin: input.gstin ?? null,
              createdAt: new Date().toISOString(),
              totalBilledPaise: 0,
            },
            ...previous.data,
          ].slice(0, 20),
          meta: { ...previous.meta, total: previous.meta.total + 1 },
        });
      return { previous, key };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(ctx.key, ctx.previous);
      setToast("Could not save this client. Please try again.");
    },
    onSuccess: () => {
      setToast(editing ? "Client updated" : "Client added");
      setOpen(false);
      form.reset();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["clients"] }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${api}/clients/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Could not archive client");
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["clients"] });
      const key = ["clients", page, search];
      const previous = queryClient.getQueryData<Page>(key);
      if (previous)
        queryClient.setQueryData<Page>(key, {
          ...previous,
          data: previous.data.filter((x) => x.id !== id),
          meta: { ...previous.meta, total: Math.max(0, previous.meta.total - 1) },
        });
      return { previous, key };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(ctx.key, ctx.previous);
      setToast("Could not archive this client");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["clients"] }),
  });
  const columns = [
    helper.accessor("name", {
      header: "Client",
      cell: (info) => (
        <Link
          href={`/clients/${info.row.original.id}`}
          className="flex items-center gap-3 font-medium hover:text-[var(--accent)]"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            <Building2 size={15} />
          </span>
          <span>
            {info.getValue()}
            <span className="mt-0.5 block text-[10px] font-normal" style={{ color: "var(--muted)" }}>
              {info.row.original.email || "No email"}
            </span>
          </span>
        </Link>
      ),
    }),
    helper.accessor("status", {
      filterFn: "equalsString",
      header: "Status",
      cell: (info) => (
        <span
          className="rounded-full px-2 py-1 text-[10px] font-medium capitalize"
          style={{
            background:
              info.getValue() === "active" ? "#e8f7f1" : info.getValue() === "lead" ? "#f1f0ff" : "var(--bg)",
            color:
              info.getValue() === "active"
                ? "#178461"
                : info.getValue() === "lead"
                  ? "#675cf5"
                  : "var(--muted)",
          }}
        >
          {info.getValue()}
        </span>
      ),
    }),
    helper.accessor("industry", {
      header: "Industry",
      cell: (info) => <span style={{ color: "var(--muted)" }}>{info.getValue() || "—"}</span>,
    }),
    helper.accessor("ownerName", { header: "Owner", cell: (info) => info.getValue() || "Unassigned" }),
    helper.accessor("gstin", {
      header: "GSTIN",
      cell: (info) => (
        <span className="font-mono text-[10px]" style={{ color: "var(--muted)" }}>
          {info.getValue() || "—"}
        </span>
      ),
    }),
    helper.accessor("totalBilledPaise", {
      header: "Total billed",
      cell: (info) => <span className="font-medium">{inr(info.getValue())}</span>,
    }),
    helper.display({
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <RowActions label={`Actions for ${row.original.name}`} actions={[
            ...(canEdit ? [{ label: "Edit", run: () => void editClient(row.original) }] : []),
            ...(canDelete ? [{ label: "Delete", destructive: true, run: () => {
              if (window.confirm(`Delete ${row.original.name} from the client list?`)) remove.mutate(row.original.id);
            } }] : []),
          ]} />
          <Link href={`/clients/${row.original.id}`} aria-label="Open client">
            <ChevronRight size={15} style={{ color: "var(--muted)" }} />
          </Link>
        </div>
      ),
    }),
  ];
  async function editClient(client: Client) {
    try {
      const response = await fetch(`${api}/clients/${client.id}`, { credentials: "include" });
      if (!response.ok) throw new Error();
      const { data } = await response.json() as { data: Client & {
        pan?: string | null; phone?: string | null; billingAddress?: string | null;
      } };
      setEditing(client);
      form.reset({
        name: data.name, status: data.status, industry: data.industry ?? "", gstin: data.gstin ?? "",
        email: data.email ?? "", pan: data.pan ?? "", phone: data.phone ?? "", billingAddress: data.billingAddress ?? "",
      });
      setOpen(true);
    } catch {
      setToast("Could not load the client for editing.");
    }
  }

  function create() {
    setEditing(null);
    form.reset({
      name: "",
      status: "lead",
      industry: "",
      gstin: "",
      pan: "",
      email: "",
      phone: "",
      billingAddress: "",
    });
    setOpen(true);
  }
  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
            Relationships
          </p>
          <h1 className="text-[28px] font-semibold tracking-[-.035em]">Clients</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Keep every relationship and conversation in one place.
          </p>
        </div>
        {canCreate && (
          <button
            onClick={create}
            className="flex h-10 items-center gap-2 rounded-lg px-3.5 text-xs font-medium text-white"
            style={{ background: "var(--accent)" }}
          >
            <Plus size={15} />
            Add client
          </button>
        )}
      </div>
      {list.isError ? (
        <div className="surface p-10 text-center">
          <p className="font-medium">Couldn’t load clients</p>
          <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
            Make sure the API is running and you have client access.
          </p>
          <button onClick={() => list.refetch()} className="mt-4 text-xs" style={{ color: "var(--accent)" }}>
            Try again
          </button>
        </div>
      ) : (
        <DataTable
          data={list.data?.data ?? []}
          columns={columns}
          page={page}
          pageSize={20}
          total={list.data?.meta.total ?? 0}
          onPageChange={setPage}
          onSearch={(v) => {
            setSearch(v);
            setPage(1);
          }}
          searchPlaceholder="Search clients..."
          canExport={canExport}
          filters={[
            {
              id: "status",
              label: "status",
              options: [
                { label: "Lead", value: "lead" },
                { label: "Active", value: "active" },
                { label: "Inactive", value: "inactive" },
              ],
            },
          ]}
          bulkActions={
            canDelete
              ? [
                  {
                    label: "Archive selected",
                    destructive: true,
                    run: async (ids) => {
                      await Promise.all(
                        ids.map(async (id) => {
                          const response = await fetch(`${api}/clients/${id}`, {
                            method: "DELETE",
                            credentials: "include",
                          });
                          if (!response.ok) throw new Error("Could not archive selected clients");
                        }),
                      );
                      void queryClient.invalidateQueries({ queryKey: ["clients"] });
                    },
                  },
                ]
              : []
          }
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
              initial={{ x: 480 }}
              animate={{ x: 0 }}
              exit={{ x: 480 }}
              transition={{ type: "spring", damping: 30, stiffness: 280 }}
              className="h-full w-full max-w-[520px] overflow-y-auto bg-[var(--panel)] p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Client workspace
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">{editing ? "Edit client" : "Add a client"}</h2>
                  <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                    Add the details your team needs to work together.
                  </p>
                </div>
                <button
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <X size={17} />
                </button>
              </div>
              <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="mt-7 space-y-4">
                {[
                  ["name", "Client name", "e.g. Acme Technologies", "text"],
                  ["industry", "Industry", "e.g. Technology", "text"],
                  ["email", "Work email", "accounts@company.in", "email"],
                  ["phone", "Phone", "+91 98765 43210", "tel"],
                  ["gstin", "GSTIN", "22AAAAA0000A1Z5", "text"],
                  ["pan", "PAN", "AAAAA0000A", "text"],
                ].map(([field, label, placeholder, type]) => (
                  <label key={field} className="block text-xs font-medium">
                    {label}
                    <input
                      type={type}
                      placeholder={placeholder}
                      {...form.register(field as keyof CreateClientInput)}
                      className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs font-normal outline-none focus:border-violet-500"
                      style={{ borderColor: "var(--line)" }}
                    />
                    {form.formState.errors[field as keyof CreateClientInput] && (
                      <span className="mt-1 block text-[10px] text-rose-600">
                        {String(form.formState.errors[field as keyof CreateClientInput]?.message)}
                      </span>
                    )}
                  </label>
                ))}
                <label className="block text-xs font-medium">
                  Status
                  <select
                    {...form.register("status")}
                    className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <option value="lead">Lead</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label className="block text-xs font-medium">
                  Billing address
                  <textarea
                    {...form.register("billingAddress")}
                    rows={3}
                    className="mt-2 w-full rounded-lg border bg-transparent p-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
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
                    className="rounded-lg px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
                    style={{ background: "var(--accent)" }}
                  >
                    {save.isPending ? "Saving…" : editing ? "Save changes" : "Create client"}
                  </button>
                </div>
              </form>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed bottom-5 right-5 z-[70] rounded-lg bg-slate-900 px-4 py-3 text-xs text-white shadow-xl"
          >
            {toast}
            <button onClick={() => setToast("")} className="ml-4 opacity-70">
              ×
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
