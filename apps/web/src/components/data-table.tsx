"use client";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Download,
  Eye,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export function DataTable<T extends { id: string }>({
  data,
  columns,
  searchPlaceholder = "Search...",
  onSearch,
  page,
  pageSize,
  total,
  onPageChange,
  onExport,
  canExport = false,
  filters = [],
  bulkActions = [],
}: {
  data: T[];
  columns: ColumnDef<T, any>[];
  searchPlaceholder?: string;
  onSearch?: (value: string) => void;
  page?: number;
  pageSize?: number;
  total?: number;
  onPageChange?: (page: number) => void;
  onExport?: () => void;
  canExport?: boolean;
  filters?: { id: string; label: string; options: { label: string; value: string }[] }[];
  bulkActions?: { label: string; run: (ids: string[]) => Promise<void>; destructive?: boolean }[];
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filter, setFilter] = useState("");
  const [showColumns, setShowColumns] = useState(false);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(searchTimer.current), []);

  function updateSearch(value: string) {
    setFilter(value);
    clearTimeout(searchTimer.current);
    if (!onSearch) return;
    if (!value) {
      onSearch("");
      return;
    }
    searchTimer.current = setTimeout(() => onSearch(value), 250);
  }

  const allColumns = useMemo<ColumnDef<T, any>[]>(
    () => [
      {
        id: "select",
        enableHiding: false,
        header: ({ table }) => (
          <input
            aria-label="Select all rows"
            type="checkbox"
            checked={table.getIsAllPageRowsSelected()}
            ref={(el) => {
              if (el) el.indeterminate = table.getIsSomePageRowsSelected();
            }}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
          />
        ),
        cell: ({ row }) => (
          <input
            aria-label="Select row"
            type="checkbox"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
          />
        ),
      },
      ...columns,
    ],
    [columns],
  );
  const table = useReactTable({
    data,
    columns: allColumns,
    state: { sorting, rowSelection: picked, globalFilter: onSearch ? "" : filter },
    onGlobalFilterChange: setFilter,
    onSortingChange: setSorting,
    onRowSelectionChange: setPicked,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: page !== undefined,
    rowCount: total,
    getRowId: (row) => row.id,
    enableRowSelection: true,
  });
  const exportCSV = () => {
    if (onExport) {
      onExport();
      return;
    }
    const rows = table.getSelectedRowModel().rows.length
      ? table.getSelectedRowModel().rows.map((x) => x.original)
      : table.getFilteredRowModel().rows.map((x) => x.original);
    const heads = table
      .getVisibleLeafColumns()
      .map((c) => c.id)
      .filter((k) => k !== "select");
    const csv = [
      heads.join(","),
      ...rows.map((row) =>
        heads.map((h) => JSON.stringify((row as Record<string, unknown>)[h] ?? "")).join(","),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "vallyron-export.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  const selected = table.getSelectedRowModel().rows.length;
  const pages = Math.max(
    1,
    page === undefined ? table.getPageCount() : Math.ceil((total ?? data.length) / (pageSize ?? table.getState().pagination.pageSize)),
  );
  return (
    <div className="surface overflow-hidden">
      <div
        className="flex flex-wrap items-center gap-2 border-b p-3 sm:px-4"
        style={{ borderColor: "var(--line)" }}
      >
        <div
          className="flex h-9 min-w-[200px] flex-1 items-center gap-2 rounded-lg px-3"
          style={{ background: "var(--bg)", color: "var(--muted)" }}
        >
          <Search size={15} />
          <input
            placeholder={searchPlaceholder}
            value={filter}
            aria-label={searchPlaceholder}
            onChange={(e) => updateSearch(e.target.value)}
            className="w-full bg-transparent text-xs text-[var(--text)] outline-none"
          />
          {filter && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => updateSearch("")}
            >
              <X size={14} />
            </button>
          )}
        </div>
        {selected > 0 && (
          <>
            <span className="text-xs" style={{ color: "var(--muted)" }}>
              {selected} selected
            </span>
            {bulkActions.map((action) => (
              <button
                key={action.label}
                onClick={async () => {
                  const ids = table.getSelectedRowModel().rows.map((row) => row.original.id);
                  await action.run(ids);
                  setPicked({});
                }}
                className="h-9 rounded-lg border px-3 text-xs"
                style={{
                  borderColor: action.destructive ? "#fecaca" : "var(--line)",
                  color: action.destructive ? "#dc2626" : "var(--text)",
                }}
              >
                {action.label}
              </button>
            ))}
          </>
        )}
        {filters.map((item) => (
          <select
            key={item.id}
            aria-label={item.label}
            defaultValue=""
            onChange={(event) => table.getColumn(item.id)?.setFilterValue(event.target.value || undefined)}
            className="h-9 rounded-lg border bg-[var(--panel)] px-3 text-xs"
            style={{ borderColor: "var(--line)" }}
          >
            <option value="">All {item.label.toLowerCase()}</option>
            {item.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ))}
        <div className="relative">
          <button
            onClick={() => setShowColumns(!showColumns)}
            className="flex h-9 items-center gap-2 rounded-lg border px-3 text-xs"
            style={{ borderColor: "var(--line)" }}
          >
            <Eye size={14} />
            Columns
          </button>
          {showColumns && (
            <div className="surface absolute right-0 top-10 z-20 min-w-40 p-2">
              {table
                .getAllLeafColumns()
                .filter((c) => c.getCanHide())
                .map((c) => (
                  <label
                    key={c.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <input
                      type="checkbox"
                      checked={c.getIsVisible()}
                      onChange={c.getToggleVisibilityHandler()}
                    />
                    {c.id}
                  </label>
                ))}
            </div>
          )}
        </div>
        {canExport && (
          <button
            onClick={exportCSV}
            className="flex h-9 items-center gap-2 rounded-lg border px-3 text-xs"
            style={{ borderColor: "var(--line)" }}
          >
            <Download size={14} />
            Export
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead
            style={{ background: "color-mix(in srgb, var(--bg) 70%, transparent)", color: "var(--muted)" }}
          >
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <th key={header.id} className="whitespace-nowrap px-4 py-3 font-medium">
                    {header.column.getCanSort() ? <button
                      onClick={header.column.getToggleSortingHandler()}
                      className="inline-flex items-center gap-1.5"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getCanSort() &&
                        (header.column.getIsSorted() === "asc" ? (
                          <ChevronDown size={13} className="rotate-180" />
                        ) : header.column.getIsSorted() === "desc" ? (
                          <ChevronDown size={13} />
                        ) : (
                          <ChevronsUpDown size={12} />
                        ))}
                    </button> : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className="border-t transition-colors hover:bg-black/[.018] dark:hover:bg-white/[.02]"
                style={{ borderColor: "var(--line)" }}
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="whitespace-nowrap px-4 py-3.5">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.getRowModel().rows.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-medium">Nothing here yet</p>
          <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
            Try a different search or create your first record.
          </p>
        </div>
      ) : (
        <div
          className="flex items-center justify-between border-t px-4 py-3"
          style={{ borderColor: "var(--line)" }}
        >
          <span className="text-[11px]" style={{ color: "var(--muted)" }}>
            {total !== undefined ? `${total.toLocaleString("en-IN")} records` : `${table.getFilteredRowModel().rows.length} records`}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px]" style={{ color: "var(--muted)" }}>
              Page {page ?? table.getState().pagination.pageIndex + 1} of {pages}
            </span>
            <button
              aria-label="Previous page"
              disabled={(page ?? table.getState().pagination.pageIndex + 1) <= 1}
              onClick={() => (onPageChange ? onPageChange((page ?? 1) - 1) : table.previousPage())}
              className="rounded-md border p-1.5 disabled:opacity-30"
              style={{ borderColor: "var(--line)" }}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              aria-label="Next page"
              disabled={(page ?? table.getState().pagination.pageIndex + 1) >= pages}
              onClick={() => (onPageChange ? onPageChange((page ?? 1) + 1) : table.nextPage())}
              className="rounded-md border p-1.5 disabled:opacity-30"
              style={{ borderColor: "var(--line)" }}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
