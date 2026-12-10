"use client";

import { useQuery } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { Download, FileDown } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DataTable } from "@/components/data-table";
import { downloadQueuedPdf } from "@/lib/download";
import { usePermission } from "@/lib/permissions";

type Month = { id: string; month: string; income: number; expense: number; profit: number };
type Result = { revenuePaise: number; expensesPaise: number; netProfitPaise: number; monthly: Month[] };
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    paise / 100,
  );
const column = createColumnHelper<Month>();
const columns = [
  column.accessor("month", {
    filterFn: "equalsString",
    header: "Period",
    cell: (cell) =>
      new Date(`${cell.getValue()}-02`).toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
  }),
  column.accessor("income", { header: "Income", cell: (cell) => money(cell.getValue()) }),
  column.accessor("expense", { header: "Expenses", cell: (cell) => money(cell.getValue()) }),
  column.accessor("profit", {
    header: "Net profit",
    cell: (cell) => <span className="font-medium">{money(cell.getValue())}</span>,
  }),
];

export default function ProfitLossPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const canExport = usePermission("reports", "export");
  const from = `${year}-04-01`;
  const to = `${year + 1}-03-31`;
  const query = useQuery({
    queryKey: ["pnl", year],
    queryFn: async () => {
      const response = await fetch(`${api}/dashboard/overview?from=${from}&to=${to}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Could not load the statement");
      return ((await response.json()) as { data: Result }).data;
    },
  });
  const data = query.data;
  const rows = (data?.monthly ?? []).map((row) => ({ ...row, id: row.month }));

  function exportCsv() {
    if (!data) return;
    const rows = [
      ["Month", "Income (INR)", "Expenses (INR)", "Net profit (INR)"],
      ...data.monthly.map((row) => [
        row.month,
        (row.income / 100).toFixed(2),
        (row.expense / 100).toFixed(2),
        (row.profit / 100).toFixed(2),
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((row) => row.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `profit-loss-${year}-${year + 1}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function exportPdf() {
    setPdfBusy(true);
    setPdfError("");
    try {
      await downloadQueuedPdf("/profit-loss/pdf", { from, to }, `profit-loss-${year}-${year + 1}.pdf`);
    } catch (error) {
      setPdfError(error instanceof Error ? error.message : "PDF export failed");
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
            Finance / Statements
          </p>
          <h1 className="text-[28px] font-semibold tracking-tight">Profit & loss</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Income and approved expenses recorded in Vallyron.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            className="h-10 rounded-lg border bg-[var(--panel)] px-3 text-xs"
            style={{ borderColor: "var(--line)" }}
          >
            {[year - 2, year - 1, year, year + 1].map((value) => (
              <option key={value} value={value}>
                FY {value}–{String(value + 1).slice(-2)}
              </option>
            ))}
          </select>
          {canExport && (
            <>
              <button
                onClick={exportCsv}
                disabled={!data}
                className="flex h-10 items-center gap-2 rounded-lg border px-3 text-xs disabled:opacity-40"
                style={{ borderColor: "var(--line)" }}
              >
                <Download size={14} />
                Export CSV
              </button>
              <button
                onClick={exportPdf}
                disabled={!data || pdfBusy}
                className="flex h-10 items-center gap-2 rounded-lg border px-3 text-xs disabled:opacity-40"
                style={{ borderColor: "var(--line)" }}
              >
                <FileDown size={14} />
                {pdfBusy ? "Preparing…" : "Export PDF"}
              </button>
            </>
          )}
        </div>
      </div>
      {pdfError && <p className="mb-3 text-xs text-rose-600">{pdfError}</p>}
      {query.isError && (
        <div className="surface mb-4 p-4 text-xs text-rose-600">
          Could not load the statement. Check your report permissions and try again.
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {[
          { label: "Total income", value: data?.revenuePaise },
          { label: "Total expenses", value: data?.expensesPaise },
          { label: "Net profit", value: data?.netProfitPaise },
        ].map((item) => (
          <div key={item.label} className="surface p-5">
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              {item.label}
            </p>
            <p className="mt-3 text-2xl font-semibold">
              {item.value === undefined ? "—" : money(item.value)}
            </p>
          </div>
        ))}
      </div>
      <div className="surface mt-5 p-5 sm:p-7">
        <h2 className="text-sm font-semibold">Monthly statement</h2>
        <div className="mt-5 h-[300px]">
          {data?.monthly.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthly}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tickFormatter={(value) =>
                    new Date(`${value}-02`).toLocaleDateString("en-IN", { month: "short" })
                  }
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                />
                <YAxis
                  tickFormatter={(value) => `₹${Math.round(value / 100000) / 10}L`}
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                />
                <Tooltip formatter={(value) => money(Number(value))} />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#675cf5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Expenses" fill="#e58d50" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="flex h-full items-center justify-center text-xs" style={{ color: "var(--muted)" }}>
              {query.isLoading
                ? "Loading statement…"
                : "No invoice or expense activity in this financial year."}
            </p>
          )}
        </div>
        <div className="mt-5">
          <DataTable
            data={rows}
            columns={columns}
            searchPlaceholder="Search months..."
            canExport={canExport}
            filters={[
              {
                id: "month",
                label: "period",
                options: (data?.monthly ?? []).map((row) => ({ label: row.month, value: row.month })),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
