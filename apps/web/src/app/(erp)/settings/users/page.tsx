"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Plus, X } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { createUserSchema, type CreateUserInput } from "@vallyron/shared";
import type { z } from "zod";
import { DataTable } from "@/components/data-table";
import { usePermission } from "@/lib/permissions";
type User = {
  id: string;
  name: string;
  email: string;
  status: string;
  createdAt: string;
  roles: { id: string; key: string; name: string }[];
};
type Page = { data: User[]; meta: { total: number } };
type Role = { id: string; key: string; name: string };
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const helper = createColumnHelper<User>();
export default function UsersPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [credentials, setCredentials] = useState("");
  const [toast, setToast] = useState("");
  const qc = useQueryClient();
  const canCreate = usePermission("users", "create"),
    canEdit = usePermission("users", "edit"),
    canExport = usePermission("users", "export");
  const users = useQuery({
    queryKey: ["users", page, search],
    queryFn: async () => {
      const r = await fetch(`${api}/users?page=${page}&pageSize=20&search=${encodeURIComponent(search)}`, {
        credentials: "include",
      });
      if (!r.ok) throw Error();
      return (await r.json()) as Page;
    },
  });
  const roles = useQuery({
    queryKey: ["roles"],
    queryFn: async () => {
      const r = await fetch(`${api}/roles`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: Role[] }).data.filter((x) => x.key !== "super_admin");
    },
  });
  const form = useForm<z.input<typeof createUserSchema>, unknown, CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { name: "", email: "", roleId: "" },
  });
  const create = useMutation({
    mutationFn: async (v: CreateUserInput) => {
      const r = await fetch(`${api}/users`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      const json = await r.json();
      if (!r.ok) throw Error(json.error?.message ?? "Could not invite user");
      return json as { data: { initialPassword: string } };
    },
    onSuccess: (r) => {
      setOpen(false);
      setCredentials(r.data.initialPassword);
      form.reset();
      void qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => setToast(e.message),
  });
  const status = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: string }) => {
      const r = await fetch(`${api}/users/${id}/status`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!r.ok) throw Error();
    },
    onMutate: async ({ id, next }) => {
      await qc.cancelQueries({ queryKey: ["users"] });
      const key = ["users", page, search];
      const prev = qc.getQueryData<Page>(key);
      if (prev)
        qc.setQueryData<Page>(key, {
          ...prev,
          data: prev.data.map((u) => (u.id === id ? { ...u, status: next } : u)),
        });
      return { key, prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(ctx.key, ctx.prev);
      setToast("Couldn’t update account status");
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["users"] }),
  });
  const cols = [
    helper.accessor("name", {
      header: "Team member",
      cell: (x) => (
        <div className="flex items-center gap-3">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-medium"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            {x
              .getValue()
              .split(/\s+/)
              .map((s) => s[0])
              .slice(0, 2)
              .join("")}
          </span>
          <span className="font-medium">
            {x.getValue()}
            <small className="mt-1 block font-normal" style={{ color: "var(--muted)" }}>
              {x.row.original.email}
            </small>
          </span>
        </div>
      ),
    }),
    helper.accessor("roles", {
      header: "Role",
      cell: (x) => (
        <div className="flex gap-1">
          {x.getValue().map((r) => (
            <span
              key={r.id}
              className="rounded-full px-2 py-1 text-[10px]"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
            >
              {r.name}
            </span>
          ))}
        </div>
      ),
    }),
    helper.accessor("status", {
      filterFn: "equalsString",
      header: "Status",
      cell: (x) => (
        <span
          className="rounded-full px-2 py-1 text-[10px] capitalize"
          style={{
            background: x.getValue() === "active" ? "#e8f7f1" : "#fff3e8",
            color: x.getValue() === "active" ? "#178461" : "#ad6a21",
          }}
        >
          {x.getValue()}
        </span>
      ),
    }),
    helper.accessor("createdAt", {
      header: "Added",
      cell: (x) =>
        new Date(x.getValue()).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
    }),
    helper.display({
      id: "actions",
      header: "",
      cell: (x) => {
        if (!canEdit) return null;
        if (x.row.original.status === "invited")
          return (
            <button
              onClick={() => status.mutate({ id: x.row.original.id, next: "active" })}
              className="text-[11px] text-emerald-600"
            >
              Activate
            </button>
          );
        return (
          x.row.original.status !== "disabled" && (
            <button
              onClick={() => status.mutate({ id: x.row.original.id, next: "disabled" })}
              className="text-[11px] text-rose-500"
            >
              Disable
            </button>
          )
        );
      },
    }),
  ];
  return (
    <div>
      <div className="mb-6">
        <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
          Settings / Access
        </p>
        <h1 className="text-[28px] font-semibold tracking-tight">Users</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          Invite teammates and manage workspace access.
        </p>
      </div>
      <div className="mb-4 flex justify-end">
        {canCreate && (
          <button
            onClick={() => setOpen(true)}
            className="flex h-10 items-center gap-2 rounded-lg px-3 text-xs text-white"
            style={{ background: "var(--accent)" }}
          >
            <Plus size={15} />
            Invite user
          </button>
        )}
      </div>
      {users.isError ? (
        <div className="surface p-10 text-center text-sm">You don’t have permission to view users.</div>
      ) : (
        <DataTable
          data={users.data?.data ?? []}
          columns={cols}
          page={page}
          pageSize={20}
          total={users.data?.meta.total ?? 0}
          onPageChange={setPage}
          onSearch={(v) => {
            setSearch(v);
            setPage(1);
          }}
          searchPlaceholder="Search users..."
          canExport={canExport}
          filters={[
            {
              id: "status",
              label: "status",
              options: ["active", "invited", "disabled"].map((value) => ({ label: value, value })),
            },
          ]}
        />
      )}
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <motion.form
              onSubmit={form.handleSubmit((v) => create.mutate(v))}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="surface w-full max-w-md p-6"
            >
              <div className="flex justify-between">
                <div>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Access
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">Invite a teammate</h2>
                </div>
                <button type="button" onClick={() => setOpen(false)}>
                  <X size={16} />
                </button>
              </div>
              <label className="mt-5 block text-xs font-medium">
                Name
                <input
                  {...form.register("name")}
                  className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                  style={{ borderColor: "var(--line)" }}
                />
              </label>
              <label className="mt-4 block text-xs font-medium">
                Work email
                <input
                  type="email"
                  {...form.register("email")}
                  className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                  style={{ borderColor: "var(--line)" }}
                />
              </label>
              <label className="mt-4 block text-xs font-medium">
                Role
                <select
                  {...form.register("roleId")}
                  className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                  style={{ borderColor: "var(--line)" }}
                >
                  <option value="">Choose role</option>
                  {roles.data?.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <p className="mt-3 text-[10px] leading-5" style={{ color: "var(--muted)" }}>
                A one-time password will appear after creating the account. Share it privately; the teammate
                can use Forgot password after signing in.
              </p>
              {create.isError && <p className="mt-3 text-xs text-rose-600">{create.error.message}</p>}
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: "var(--line)" }}
                >
                  Cancel
                </button>
                <button
                  disabled={create.isPending}
                  className="rounded-lg px-3 py-2 text-xs text-white"
                  style={{ background: "var(--accent)" }}
                >
                  {create.isPending ? "Creating…" : "Create account"}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {credentials && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div className="surface w-full max-w-md p-6">
              <div className="flex items-center gap-2 text-emerald-700">
                <Check size={18} />
                <h2 className="font-semibold">Account created</h2>
              </div>
              <p className="mt-2 text-xs leading-5" style={{ color: "var(--muted)" }}>
                Copy the one-time password and share it with the teammate privately. It won’t be shown again.
              </p>
              <div className="mt-4 flex gap-2">
                <code className="flex-1 rounded-lg bg-[var(--bg)] p-3 text-xs">{credentials}</code>
                <button
                  onClick={() => navigator.clipboard.writeText(credentials)}
                  className="rounded-lg border px-3"
                  style={{ borderColor: "var(--line)" }}
                  title="Copy password"
                >
                  <Copy size={15} />
                </button>
              </div>
              <button
                onClick={() => setCredentials("")}
                className="mt-5 w-full rounded-lg px-3 py-2 text-xs text-white"
                style={{ background: "var(--accent)" }}
              >
                Done
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {toast && (
        <div className="fixed bottom-5 right-5 rounded-lg bg-slate-900 px-4 py-3 text-xs text-white">
          {toast}
          <button className="ml-3" onClick={() => setToast("")}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
