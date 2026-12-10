"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { modules, actions, type Permission } from "@vallyron/shared";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Plus, Shield, X } from "lucide-react";
import { useState } from "react";
import { usePermission } from "@/lib/permissions";
type Role = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: Permission[];
};
const labels: Record<string, string> = {
  dashboard: "Dashboard & reports",
  users: "Users",
  roles: "Roles",
  settings: "Settings",
  audit: "Audit log",
  clients: "Clients",
  employees: "Employees",
  invoices: "Invoices",
  payments: "Payments",
  expenses: "Expenses",
  projects: "Projects & tasks",
  attendance: "Attendance & leave",
  payroll: "Payroll",
  vendors: "Vendors",
  inventory: "Inventory & assets",
  quotations: "Quotations",
  reports: "Reports",
  notifications: "Notifications",
};
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
export default function RolesPage() {
  const [active, setActive] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [toast, setToast] = useState("");
  const qc = useQueryClient();
  const canCreate = usePermission("roles", "create"),
    canEdit = usePermission("roles", "edit"),
    canDelete = usePermission("roles", "delete");
  const q = useQuery({
    queryKey: ["roles"],
    queryFn: async () => {
      const r = await fetch(`${api}/roles`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: Role[] }).data;
    },
  });
  const selected = q.data?.find((x) => x.id === active) ?? q.data?.[0];
  const save = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      const r = await fetch(`${api}/roles/${selected.id}/permissions`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissions }),
      });
      if (!r.ok) throw Error();
    },
    onSuccess: () => {
      setToast("Role permissions saved");
      void qc.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: () => setToast("Could not save role permissions"),
  });
  const create = useMutation({
    mutationFn: async () => {
      const r = await fetch(`${api}/roles`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, key, description, permissions }),
      });
      if (!r.ok) throw Error("Could not create role");
      return (await r.json()) as { data: Role };
    },
    onSuccess: async (res) => {
      setOpen(false);
      setActive(res.data.id);
      reset();
      await qc.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (e) => setToast(e.message),
  });
  function reset() {
    setName("");
    setKey("");
    setDescription("");
    setPermissions([]);
  }
  function toggle(target: Permission, setter: typeof setPermissions, value: Permission[]) {
    setter(
      value.some((x) => x.module === target.module && x.action === target.action)
        ? value.filter((x) => !(x.module === target.module && x.action === target.action))
        : [...value, target],
    );
  }
  const activePermissions = selected?.id === active ? permissions : (selected?.permissions ?? []);
  return (
    <div>
      <div className="mb-6">
        <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
          Settings / Access
        </p>
        <h1 className="text-[28px] font-semibold tracking-tight">Roles & permissions</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          Choose which modules each role can view and change.
        </p>
      </div>
      {q.isError ? (
        <div className="surface p-10 text-center text-sm">You don’t have permission to manage roles.</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
          <section className="surface h-fit p-2">
            {q.data?.map((role) => (
              <button
                key={role.id}
                onClick={() => {
                  setActive(role.id);
                  setPermissions(role.permissions);
                }}
                className="mb-1 flex w-full items-center gap-3 rounded-lg p-3 text-left"
                style={{
                  background: (active || q.data?.[0]?.id) === role.id ? "var(--accent-soft)" : "transparent",
                }}
              >
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg"
                  style={{ color: "var(--accent)", background: "var(--panel)" }}
                >
                  <Shield size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{role.name}</span>
                  <span className="text-[10px] capitalize" style={{ color: "var(--muted)" }}>
                    {role.isSystem ? "System role" : "Custom role"}
                  </span>
                </span>
              </button>
            ))}
            {canCreate && (
              <button
                onClick={() => {
                  reset();
                  setOpen(true);
                }}
                className="mt-2 flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs"
                style={{ borderColor: "var(--line)", color: "var(--accent)" }}
              >
                <Plus size={14} />
                Create role
              </button>
            )}
          </section>
          <section className="surface overflow-hidden">
            <div
              className="flex flex-wrap items-start justify-between gap-3 border-b p-5"
              style={{ borderColor: "var(--line)" }}
            >
              <div>
                <h2 className="text-sm font-semibold">{selected?.name ?? "Choose a role"}</h2>
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  {selected?.description || "Control access for this role across each module."}
                </p>
              </div>
              {selected?.key === "super_admin" && (
                <span className="rounded-full bg-violet-50 px-2 py-1 text-[10px] text-violet-700">
                  Unrestricted
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr style={{ color: "var(--muted)" }}>
                    <th className="px-5 py-3 text-left font-medium">Module</th>
                    {actions.map((action) => (
                      <th key={action} className="px-3 py-3 text-center font-medium capitalize">
                        {action}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {modules.map((module) => (
                    <tr key={module} className="border-t" style={{ borderColor: "var(--line)" }}>
                      <td className="px-5 py-3 font-medium">{labels[module] ?? module}</td>
                      {actions.map((action) => {
                        const checked = activePermissions.some(
                          (p) => p.module === module && p.action === action,
                        );
                        return (
                          <td key={action} className="px-3 py-3 text-center">
                            <input
                              aria-label={`${labels[module]} ${action}`}
                              type="checkbox"
                              checked={checked}
                              disabled={!canEdit || selected?.key === "super_admin"}
                              onChange={() => toggle({ module, action }, setPermissions, activePermissions)}
                              className="accent-violet-600"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {canEdit && selected?.key !== "super_admin" && (
              <div className="flex justify-end border-t p-4" style={{ borderColor: "var(--line)" }}>
                <button
                  disabled={save.isPending}
                  onClick={() => save.mutate()}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-white"
                  style={{ background: "var(--accent)" }}
                >
                  {save.isPending ? "Saving…" : "Save permissions"}
                </button>
              </div>
            )}
          </section>
        </div>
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
            <motion.div
              className="surface w-full max-w-md p-6"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
            >
              <div className="flex justify-between">
                <div>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Access
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">Create a role</h2>
                </div>
                <button onClick={() => setOpen(false)}>
                  <X size={16} />
                </button>
              </div>
              <label className="mt-5 block text-xs font-medium">
                Role name
                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setKey(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "_")
                        .replace(/^_|_$/g, ""),
                    );
                  }}
                  className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                  style={{ borderColor: "var(--line)" }}
                />
              </label>
              <label className="mt-4 block text-xs font-medium">
                Role key
                <input
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 font-mono text-xs"
                  style={{ borderColor: "var(--line)" }}
                />
              </label>
              <label className="mt-4 block text-xs font-medium">
                Description
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="mt-2 w-full rounded-lg border bg-transparent p-3 text-xs"
                  style={{ borderColor: "var(--line)" }}
                />
              </label>
              <div
                className="mt-4 max-h-36 overflow-auto rounded-lg border p-2"
                style={{ borderColor: "var(--line)" }}
              >
                {modules.map((module) => (
                  <div
                    key={module}
                    className="grid grid-cols-[1fr_repeat(5,28px)] items-center border-b py-1.5 last:border-0"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <span className="text-[10px]">{labels[module]}</span>
                    {actions.map((action) => (
                      <input
                        key={action}
                        title={`${labels[module]} ${action}`}
                        type="checkbox"
                        checked={permissions.some((x) => x.module === module && x.action === action)}
                        onChange={() => toggle({ module, action }, setPermissions, permissions)}
                        className="accent-violet-600"
                      />
                    ))}
                  </div>
                ))}
              </div>
              {create.isError && <p className="mt-3 text-xs text-rose-600">{create.error.message}</p>}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  onClick={() => setOpen(false)}
                  className="rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: "var(--line)" }}
                >
                  Cancel
                </button>
                <button
                  onClick={() => create.mutate()}
                  disabled={create.isPending || !name || !key}
                  className="rounded-lg px-3 py-2 text-xs text-white disabled:opacity-50"
                  style={{ background: "var(--accent)" }}
                >
                  <Check size={13} className="mr-1 inline" />
                  Create role
                </button>
              </div>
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
