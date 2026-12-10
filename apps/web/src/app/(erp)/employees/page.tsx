"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { AnimatePresence, motion } from "framer-motion";
import { Grid2X2, Plus, Users as UsersIcon, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { createEmployeeSchema, type CreateEmployeeInput } from "@vallyron/shared";
import type { z } from "zod";
import { DataTable } from "@/components/data-table";
import { usePermission } from "@/lib/permissions";
type Employee = {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  status: string;
  startDate: string;
  department: string | null;
  designation: string | null;
};
type Page = { data: Employee[]; meta: { total: number } };
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const helper = createColumnHelper<Employee>();
export default function EmployeesPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"table" | "cards">("table");
  const qc = useQueryClient();
  const canCreate = usePermission("employees", "create"),
    canExport = usePermission("employees", "export"),
    canDelete = usePermission("employees", "delete");
  const q = useQuery({
    queryKey: ["employees", page, search],
    queryFn: async () => {
      const r = await fetch(
        `${api}/employees?page=${page}&pageSize=20&search=${encodeURIComponent(search)}`,
        { credentials: "include" },
      );
      if (!r.ok) throw Error();
      return (await r.json()) as Page;
    },
  });
  const refs = useQuery({
    queryKey: ["employee-refs"],
    queryFn: async () => {
      const r = await fetch(`${api}/employees/reference-data`, { credentials: "include" });
      if (!r.ok) throw Error();
      return (await r.json()) as {
        data: {
          departments: { id: string; name: string }[];
          designations: { id: string; name: string; departmentId: string | null }[];
        };
      };
    },
  });
  const form = useForm<z.input<typeof createEmployeeSchema>, unknown, CreateEmployeeInput>({
    resolver: zodResolver(createEmployeeSchema),
    defaultValues: {
      employeeCode: "",
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      dateOfBirth: undefined,
      address: "",
      status: "active",
      startDate: new Date(),
      endDate: undefined,
    },
  });
  const save = useMutation({
    mutationFn: async (v: CreateEmployeeInput) => {
      const r = await fetch(`${api}/employees`, {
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
      void qc.invalidateQueries({ queryKey: ["employees"] });
    },
  });
  const cols = [
    helper.accessor("employeeCode", {
      header: "ID",
      cell: (x) => (
        <span className="font-mono text-[10px]" style={{ color: "var(--muted)" }}>
          {x.getValue()}
        </span>
      ),
    }),
    helper.accessor("firstName", {
      header: "Employee",
      cell: (x) => (
        <Link
          href={`/employees/${x.row.original.id}`}
          className="flex items-center gap-3 font-medium hover:text-[var(--accent)]"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full text-xs"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            {x.row.original.firstName[0]}
            {x.row.original.lastName[0]}
          </span>
          <span>
            {x.getValue()} {x.row.original.lastName}
            <small className="mt-0.5 block font-normal" style={{ color: "var(--muted)" }}>
              {x.row.original.email}
            </small>
          </span>
        </Link>
      ),
    }),
    helper.accessor("department", { header: "Department", cell: (x) => x.getValue() ?? "—" }),
    helper.accessor("designation", { header: "Designation", cell: (x) => x.getValue() ?? "—" }),
    helper.accessor("status", {
      filterFn: "equalsString",
      header: "Status",
      cell: (x) => (
        <span
          className="rounded-full px-2 py-1 text-[10px] capitalize"
          style={{
            background: x.getValue() === "active" ? "#e8f7f1" : "var(--bg)",
            color: x.getValue() === "active" ? "#178461" : "var(--muted)",
          }}
        >
          {x.getValue()}
        </span>
      ),
    }),
    helper.accessor("startDate", {
      header: "Start date",
      cell: (x) =>
        new Date(x.getValue()).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
    }),
  ];
  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
            People
          </p>
          <h1 className="text-[28px] font-semibold tracking-tight">Employees</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            A home for the people behind the work.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setView(view === "table" ? "cards" : "table")}
            className="flex h-10 items-center gap-2 rounded-lg border px-3 text-xs"
            style={{ borderColor: "var(--line)" }}
          >
            <Grid2X2 size={14} />
            {view === "table" ? "Card view" : "Table view"}
          </button>
          {canCreate && (
            <button
              onClick={() => setOpen(true)}
              className="flex h-10 items-center gap-2 rounded-lg px-3 text-xs font-medium text-white"
              style={{ background: "var(--accent)" }}
            >
              <Plus size={15} />
              Add employee
            </button>
          )}
        </div>
      </div>
      {q.isError ? (
        <div className="surface p-10 text-center text-sm">
          Couldn’t load employee directory. Check API access and try again.
        </div>
      ) : view === "table" ? (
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
          searchPlaceholder="Search employees..."
          canExport={canExport}
          filters={[
            {
              id: "status",
              label: "status",
              options: [
                { label: "Onboarding", value: "onboarding" },
                { label: "Active", value: "active" },
                { label: "Offboarding", value: "offboarding" },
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
                          const response = await fetch(`${api}/employees/${id}`, {
                            method: "DELETE",
                            credentials: "include",
                          });
                          if (!response.ok) throw new Error("Could not archive selected employees");
                        }),
                      );
                      void qc.invalidateQueries({ queryKey: ["employees"] });
                    },
                  },
                ]
              : []
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data?.data.map((e) => (
            <Link
              href={`/employees/${e.id}`}
              key={e.id}
              className="surface p-5 transition-transform hover:-translate-y-0.5"
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-medium"
                  style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  {e.firstName[0]}
                  {e.lastName[0]}
                </span>
                <span>
                  <strong className="text-sm">
                    {e.firstName} {e.lastName}
                  </strong>
                  <small className="mt-1 block text-xs" style={{ color: "var(--muted)" }}>
                    {e.designation}
                  </small>
                </span>
              </div>
              <div
                className="mt-5 flex justify-between border-t pt-4 text-xs"
                style={{ borderColor: "var(--line)", color: "var(--muted)" }}
              >
                <span>{e.department || "No department"}</span>
                <span className="capitalize">{e.status}</span>
              </div>
            </Link>
          ))}
          {!q.data?.data.length && (
            <div className="surface col-span-full flex flex-col items-center p-14 text-center">
              <UsersIcon size={24} style={{ color: "var(--accent)" }} />
              <p className="mt-3 text-sm font-medium">Your directory is ready</p>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                Add your first teammate to get started.
              </p>
            </div>
          )}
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
              className="h-full w-full max-w-[520px] overflow-y-auto bg-[var(--panel)] p-6 shadow-2xl"
            >
              <div className="flex justify-between">
                <div>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    People operations
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">Add employee</h2>
                </div>
                <button onClick={() => setOpen(false)}>
                  <X size={17} />
                </button>
              </div>
              <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="mt-6 space-y-4">
                {[
                  ["employeeCode", "Employee ID"],
                  ["firstName", "First name"],
                  ["lastName", "Last name"],
                  ["email", "Work email"],
                ].map(([key, label]) => (
                  <label key={key} className="block text-xs font-medium">
                    {label}
                    <input
                      {...form.register(key as keyof CreateEmployeeInput)}
                      className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    />
                    {form.formState.errors[key as keyof CreateEmployeeInput] && (
                      <small className="text-rose-600">
                        {String(form.formState.errors[key as keyof CreateEmployeeInput]?.message)}
                      </small>
                    )}
                  </label>
                ))}
                <label className="block text-xs font-medium">
                  Phone
                  <input
                    {...form.register("phone")}
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
                <label className="block text-xs font-medium">
                  Date of birth
                  <input
                    type="date"
                    {...form.register("dateOfBirth")}
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
                <label className="block text-xs font-medium">
                  Address
                  <textarea
                    rows={2}
                    {...form.register("address")}
                    className="mt-2 w-full rounded-lg border bg-transparent p-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  />
                </label>
                <label className="block text-xs font-medium">
                  Employment status
                  <select
                    {...form.register("status")}
                    className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <option value="onboarding">Onboarding</option>
                    <option value="active">Active</option>
                    <option value="offboarding">Offboarding</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label className="block text-xs font-medium">
                  Department
                  <select
                    {...form.register("departmentId")}
                    className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <option value="">Choose department</option>
                    {refs.data?.data.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium">
                  Designation
                  <select
                    {...form.register("designationId")}
                    className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <option value="">Choose designation</option>
                    {refs.data?.data.designations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium">
                  Start date
                  <input
                    type="date"
                    {...form.register("startDate", { valueAsDate: true })}
                    className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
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
                    className="rounded-lg px-4 py-2 text-xs text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    {save.isPending ? "Saving…" : "Create employee"}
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
