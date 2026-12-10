"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import {
  createDepartmentSchema,
  createDesignationSchema,
  type CreateDepartmentInput,
  type CreateDesignationInput,
} from "@vallyron/shared";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { DataTable } from "@/components/data-table";
import { usePermission } from "@/lib/permissions";

type Department = { id: string; name: string };
type Designation = { id: string; name: string; departmentId: string | null };
type References = { departments: Department[]; designations: Designation[] };
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const dc = createColumnHelper<Department>();
const gc = createColumnHelper<Designation>();
export default function DepartmentsPage() {
  const [which, setWhich] = useState<"department" | "designation" | null>(null);
  const qc = useQueryClient();
  const canCreate = usePermission("employees", "create"),
    canDelete = usePermission("employees", "delete");
  const refs = useQuery({
    queryKey: ["employee-refs"],
    queryFn: async () => {
      const r = await fetch(`${api}/employees/reference-data`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: References }).data;
    },
  });
  const deptForm = useForm<z.input<typeof createDepartmentSchema>, unknown, CreateDepartmentInput>({
    resolver: zodResolver(createDepartmentSchema),
    defaultValues: { name: "", description: "" },
  });
  const designationForm = useForm<z.input<typeof createDesignationSchema>, unknown, CreateDesignationInput>({
    resolver: zodResolver(createDesignationSchema),
    defaultValues: { name: "", departmentId: "" },
  });
  const addDept = useMutation({
    mutationFn: async (v: CreateDepartmentInput) => {
      const r = await fetch(`${api}/employees/departments`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!r.ok) throw Error("Could not create department");
      return r.json();
    },
    onSuccess: () => {
      setWhich(null);
      deptForm.reset();
      void qc.invalidateQueries({ queryKey: ["employee-refs"] });
    },
  });
  const addDesignation = useMutation({
    mutationFn: async (v: CreateDesignationInput) => {
      const r = await fetch(`${api}/employees/designations`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!r.ok) throw Error("Could not create designation");
      return r.json();
    },
    onSuccess: () => {
      setWhich(null);
      designationForm.reset();
      void qc.invalidateQueries({ queryKey: ["employee-refs"] });
    },
  });
  const remove = useMutation({
    mutationFn: async ({ kind, id }: { kind: string; id: string }) => {
      const r = await fetch(`${api}/employees/${kind}/${id}`, { method: "DELETE", credentials: "include" });
      if (!r.ok) throw Error();
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["employee-refs"] }),
  });
  const departments = refs.data?.departments ?? [];
  const designations = refs.data?.designations ?? [];
  const dcols = [
    dc.accessor("name", {
      header: "Department",
      cell: (x) => <span className="font-medium">{x.getValue()}</span>,
    }),
    dc.display({
      id: "actions",
      header: "",
      cell: (x) =>
        canDelete && (
          <button
            onClick={() => remove.mutate({ kind: "departments", id: x.row.original.id })}
            className="text-[11px] text-rose-500"
          >
            Archive
          </button>
        ),
    }),
  ];
  const gcols = [
    gc.accessor("name", {
      header: "Designation",
      cell: (x) => <span className="font-medium">{x.getValue()}</span>,
    }),
    gc.accessor("departmentId", {
      filterFn: "equalsString",
      header: "Department",
      cell: (x) => departments.find((d) => d.id === x.getValue())?.name ?? "—",
    }),
    gc.display({
      id: "actions",
      header: "",
      cell: (x) =>
        canDelete && (
          <button
            onClick={() => remove.mutate({ kind: "designations", id: x.row.original.id })}
            className="text-[11px] text-rose-500"
          >
            Archive
          </button>
        ),
    }),
  ];
  return (
    <div>
      <div className="mb-6">
        <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
          Settings / People
        </p>
        <h1 className="text-[28px] font-semibold tracking-tight">Departments & designations</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          Organize the employee directory around your team.
        </p>
      </div>
      <section className="mb-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Departments</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Teams and business units.
            </p>
          </div>
          {canCreate && (
            <button
              onClick={() => setWhich("department")}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-white"
              style={{ background: "var(--accent)" }}
            >
              <Plus size={14} />
              Add department
            </button>
          )}
        </div>
        <DataTable
          data={departments}
          columns={dcols}
          searchPlaceholder="Search departments..."
          canExport={usePermission("employees", "export")}
        />
      </section>
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Designations</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Job titles used in employee profiles.
            </p>
          </div>
          {canCreate && (
            <button
              onClick={() => setWhich("designation")}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-white"
              style={{ background: "var(--accent)" }}
            >
              <Plus size={14} />
              Add designation
            </button>
          )}
        </div>
        <DataTable
          data={designations}
          columns={gcols}
          searchPlaceholder="Search designations..."
          canExport={usePermission("employees", "export")}
          filters={[
            {
              id: "departmentId",
              label: "department",
              options: departments.map((department) => ({ label: department.name, value: department.id })),
            },
          ]}
        />
      </section>
      <AnimatePresence>
        {which && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setWhich(null);
            }}
          >
            <motion.div
              className="surface w-full max-w-md p-6"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
            >
              <div className="flex justify-between">
                <h2 className="text-lg font-semibold">Add {which}</h2>
                <button onClick={() => setWhich(null)}>
                  <X size={16} />
                </button>
              </div>
              {which === "department" ? (
                <form onSubmit={deptForm.handleSubmit((v) => addDept.mutate(v))}>
                  <label className="mt-5 block text-xs font-medium">
                    Department name
                    <input
                      {...deptForm.register("name")}
                      className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    />
                  </label>
                  <label className="mt-4 block text-xs font-medium">
                    Description
                    <textarea
                      {...deptForm.register("description")}
                      rows={2}
                      className="mt-2 w-full rounded-lg border bg-transparent p-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    />
                  </label>
                  <button
                    disabled={addDept.isPending}
                    className="mt-5 w-full rounded-lg py-2.5 text-xs text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    Save department
                  </button>
                </form>
              ) : (
                <form onSubmit={designationForm.handleSubmit((v) => addDesignation.mutate(v))}>
                  <label className="mt-5 block text-xs font-medium">
                    Designation
                    <input
                      {...designationForm.register("name")}
                      className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    />
                  </label>
                  <label className="mt-4 block text-xs font-medium">
                    Department
                    <select
                      {...designationForm.register("departmentId")}
                      className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <option value="">No department</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    disabled={addDesignation.isPending}
                    className="mt-5 w-full rounded-lg py-2.5 text-xs text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    Save designation
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
