"use client";
import { useQuery } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { Activity } from "lucide-react";
import { useState } from "react";
import { DataTable } from "@/components/data-table";
import { usePermission } from "@/lib/permissions";
type Log = {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  module: string;
  recordId: string | null;
  summary: string;
  createdAt: string;
};
type Page = { data: Log[]; meta: { total: number } };
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const helper = createColumnHelper<Log>();
export default function AuditPage() {
  const [page, setPage] = useState(1);
  const [module, setModule] = useState("");
  const canExport = usePermission("audit", "export");
  const q = useQuery({
    queryKey: ["audit", page, module],
    queryFn: async () => {
      const r = await fetch(`${api}/audit?page=${page}&pageSize=30${module ? `&module=${module}` : ""}`, {
        credentials: "include",
      });
      if (!r.ok) throw Error();
      return (await r.json()) as Page;
    },
  });
  const cols = [
    helper.accessor("summary", {
      header: "Change",
      cell: (x) => (
        <div className="flex items-center gap-3">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            <Activity size={15} />
          </span>
          <span className="font-medium">
            {x.getValue()}
            <small className="mt-1 block font-normal capitalize" style={{ color: "var(--muted)" }}>
              {x.row.original.module} · {x.row.original.action}
            </small>
          </span>
        </div>
      ),
    }),
    helper.accessor("module", {
      header: "Module",
      cell: (x) => <span className="capitalize">{x.getValue()}</span>,
    }),
    helper.accessor("action", {
      header: "Action",
      filterFn: "equalsString",
      cell: (x) => <span className="capitalize">{x.getValue()}</span>,
    }),
    helper.accessor("actorName", { header: "Changed by", cell: (x) => x.getValue() || "System" }),
    helper.accessor("createdAt", {
      header: "When",
      cell: (x) =>
        new Date(x.getValue()).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
    }),
    helper.accessor("recordId", {
      header: "Record",
      cell: (x) => (
        <span className="font-mono text-[10px]" style={{ color: "var(--muted)" }}>
          {x.getValue()?.slice(0, 8) ?? "—"}
        </span>
      ),
    }),
  ];
  return (
    <div>
      <div className="mb-6">
        <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
          Settings / Security
        </p>
        <h1 className="text-[28px] font-semibold tracking-tight">Audit log</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          A record of changes made across your workspace.
        </p>
      </div>
      <div className="mb-4 flex justify-end">
        <select
          value={module}
          onChange={(e) => {
            setModule(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border bg-[var(--panel)] px-3 text-xs"
          style={{ borderColor: "var(--line)" }}
        >
          <option value="">All modules</option>
          {["clients", "employees", "invoices", "payments", "expenses", "settings", "users", "roles"].map(
            (x) => (
              <option key={x} value={x} className="capitalize">
                {x}
              </option>
            ),
          )}
        </select>
      </div>
      {q.isError ? (
        <div className="surface p-10 text-center text-sm">
          Couldn’t load the audit log. Check your audit permissions.
        </div>
      ) : (
        <DataTable
          data={q.data?.data ?? []}
          columns={cols}
          page={page}
          pageSize={30}
          total={q.data?.meta.total ?? 0}
          onPageChange={setPage}
          searchPlaceholder="Search audit entries..."
          canExport={canExport}
          filters={[
            {
              id: "action",
              label: "action",
              options: ["create", "edit", "delete"].map((value) => ({ label: value, value })),
            },
          ]}
        />
      )}
    </div>
  );
}
