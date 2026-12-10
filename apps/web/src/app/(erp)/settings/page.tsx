"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Building, CalendarDays, FileText, Plus, Shield, Users, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  createTaxRateSchema,
  type CreateTaxRateInput,
  updateCompanySchema,
  type UpdateCompanyInput,
} from "@vallyron/shared";
import type { z } from "zod";
import { usePermission } from "@/lib/permissions";
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
type Company = {
  name: string;
  address: string | null;
  gstin: string | null;
  pan: string | null;
  financialYearStartMonth: number;
};
type TaxRate = { id: string; name: string; rateBps: number; activeFrom: string; activeTo: string | null };
export default function SettingsPage() {
  const [tab, setTab] = useState("Company profile");
  const [addTax, setAddTax] = useState(false);
  const qc = useQueryClient();
  const canEdit = usePermission("settings", "edit"),
    canCreate = usePermission("settings", "create"),
    canDelete = usePermission("settings", "delete");
  const company = useQuery({
    queryKey: ["company-settings"],
    queryFn: async () => {
      const r = await fetch(`${api}/settings/company`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: Company | null }).data;
    },
  });
  const rates = useQuery({
    queryKey: ["tax-rates"],
    queryFn: async () => {
      const r = await fetch(`${api}/settings/tax-rates`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: TaxRate[] }).data;
    },
  });
  const form = useForm<z.input<typeof updateCompanySchema>, unknown, UpdateCompanyInput>({
    resolver: zodResolver(updateCompanySchema),
    defaultValues: { name: "", address: "", gstin: "", pan: "", financialYearStartMonth: 4 },
  });
  useEffect(() => {
    if (company.data)
      form.reset({
        ...company.data,
        address: company.data.address ?? "",
        gstin: company.data.gstin ?? "",
        pan: company.data.pan ?? "",
      });
  }, [company.data, form]);
  const save = useMutation({
    mutationFn: async (v: UpdateCompanyInput) => {
      const r = await fetch(`${api}/settings/company`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!r.ok) throw Error();
      return r.json();
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["company-settings"] }),
  });
  const taxForm = useForm<z.input<typeof createTaxRateSchema>, unknown, CreateTaxRateInput>({
    resolver: zodResolver(createTaxRateSchema),
    defaultValues: { name: "", rateBps: 1800, activeFrom: new Date(), activeTo: undefined },
  });
  const add = useMutation({
    mutationFn: async (v: CreateTaxRateInput) => {
      const r = await fetch(`${api}/settings/tax-rates`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!r.ok) throw Error();
      return r.json();
    },
    onSuccess: () => {
      setAddTax(false);
      taxForm.reset();
      void qc.invalidateQueries({ queryKey: ["tax-rates"] });
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const r = await fetch(`${api}/settings/tax-rates/${id}`, { method: "DELETE", credentials: "include" });
      if (!r.ok) throw Error();
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["tax-rates"] }),
  });
  const tabs = [
    { name: "Company profile", icon: Building },
    { name: "Financial year", icon: CalendarDays },
    { name: "Tax rates", icon: FileText },
  ];
  return (
    <div>
      <div className="mb-7">
        <p className="mb-2 text-xs" style={{ color: "var(--muted)" }}>
          Workspace
        </p>
        <h1 className="text-[28px] font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          Company details, access and accounting defaults.
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        <nav className="surface h-fit p-2">
          {tabs.map(({ name, icon: Icon }) => (
            <button
              key={name}
              onClick={() => setTab(name)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs"
              style={{
                background: tab === name ? "var(--accent-soft)" : "transparent",
                color: tab === name ? "var(--accent)" : "var(--muted)",
              }}
            >
              <Icon size={15} />
              {name}
            </button>
          ))}
          <div className="my-2 border-t" style={{ borderColor: "var(--line)" }} />
          {[
            ["Departments", "/settings/departments", Building],
            ["Users", "/settings/users", Users],
            ["Roles & access", "/settings/roles", Shield],
            ["Audit log", "/settings/audit", FileText],
          ].map(([name, href, Icon]) => (
            <Link
              key={String(href)}
              href={String(href)}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs"
              style={{ color: "var(--muted)" }}
            >
              <Icon size={15} />
              {String(name)}
            </Link>
          ))}
        </nav>
        <section className="surface p-5 sm:p-7">
          {tab === "Company profile" ? (
            <>
              <h2 className="text-base font-semibold">Company profile</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                This information appears on invoices and reports.
              </p>
              <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="mt-6 max-w-2xl space-y-4">
                {[
                  ["name", "Company name", "Vallyron Technologies"],
                  ["address", "Registered address", "Bengaluru, Karnataka"],
                  ["gstin", "GSTIN", "29AABCV1234A1Z5"],
                  ["pan", "PAN", "AABCV1234A"],
                ].map(([key, label, placeholder]) => (
                  <label key={key} className="block text-xs font-medium">
                    {label}
                    {key === "address" ? (
                      <textarea
                        rows={3}
                        placeholder={placeholder}
                        {...form.register(key as keyof UpdateCompanyInput)}
                        className="mt-2 w-full rounded-lg border bg-transparent p-3 text-xs font-normal"
                        style={{ borderColor: "var(--line)" }}
                      />
                    ) : (
                      <input
                        placeholder={placeholder}
                        {...form.register(key as keyof UpdateCompanyInput)}
                        className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs font-normal"
                        style={{ borderColor: "var(--line)" }}
                      />
                    )}
                    {form.formState.errors[key as keyof UpdateCompanyInput] && (
                      <small className="text-rose-600">
                        {String(form.formState.errors[key as keyof UpdateCompanyInput]?.message)}
                      </small>
                    )}
                  </label>
                ))}
                {canEdit && (
                  <button
                    disabled={save.isPending}
                    className="rounded-lg px-4 py-2.5 text-xs font-medium text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    {save.isPending ? "Saving…" : "Save profile"}
                  </button>
                )}
              </form>
            </>
          ) : tab === "Financial year" ? (
            <>
              <h2 className="text-base font-semibold">Financial year</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                Set the first month used for financial-year reports.
              </p>
              <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="mt-6 max-w-md">
                <label className="block text-xs font-medium">
                  Financial year starts
                  <select
                    {...form.register("financialYearStartMonth", { valueAsNumber: true })}
                    className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs"
                    style={{ borderColor: "var(--line)" }}
                  >
                    {[
                      "January",
                      "February",
                      "March",
                      "April",
                      "May",
                      "June",
                      "July",
                      "August",
                      "September",
                      "October",
                      "November",
                      "December",
                    ].map((m, i) => (
                      <option key={m} value={i + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="mt-3 text-xs" style={{ color: "var(--muted)" }}>
                  India’s common financial year runs from April to March.
                </p>
                {canEdit && (
                  <button
                    disabled={save.isPending}
                    className="mt-5 rounded-lg px-4 py-2.5 text-xs font-medium text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    Save financial year
                  </button>
                )}
              </form>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold">Tax rates</h2>
                  <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                    Rates are copied onto invoices when they’re created.
                  </p>
                </div>
                {canCreate && (
                  <button
                    onClick={() => setAddTax(true)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    <Plus size={14} />
                    Add rate
                  </button>
                )}
              </div>
              <div className="mt-5 divide-y" style={{ borderColor: "var(--line)" }}>
                {rates.data?.map((rate) => (
                  <div key={rate.id} className="flex items-center gap-3 py-3">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-semibold"
                      style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      {rate.rateBps / 100}%
                    </span>
                    <span className="flex-1">
                      <strong className="text-xs">{rate.name}</strong>
                      <small className="mt-1 block" style={{ color: "var(--muted)" }}>
                        Active since {new Date(rate.activeFrom).toLocaleDateString("en-IN")}
                      </small>
                    </span>
                    {canDelete && (
                      <button onClick={() => remove.mutate(rate.id)} className="text-xs text-rose-500">
                        Archive
                      </button>
                    )}
                  </div>
                ))}
                {!rates.data?.length && (
                  <p className="py-10 text-center text-xs" style={{ color: "var(--muted)" }}>
                    No tax rates created yet.
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </div>
      <AnimatePresence>
        {addTax && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setAddTax(false);
            }}
          >
            <motion.form
              onSubmit={taxForm.handleSubmit((v) => add.mutate(v))}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="surface w-full max-w-md p-6"
            >
              <div className="flex justify-between">
                <h3 className="text-base font-semibold">Add tax rate</h3>
                <button type="button" onClick={() => setAddTax(false)}>
                  <X size={16} />
                </button>
              </div>
              <label className="mt-5 block text-xs font-medium">
                Name
                <input
                  {...taxForm.register("name")}
                  placeholder="GST 18%"
                  className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                  style={{ borderColor: "var(--line)" }}
                />
              </label>
              <label className="mt-4 block text-xs font-medium">
                Rate (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  {...taxForm.register("rateBps", { setValueAs: (v) => Math.round(Number(v) * 100) })}
                  className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                  style={{ borderColor: "var(--line)" }}
                />
              </label>
              <label className="mt-4 block text-xs font-medium">
                Effective from
                <input
                  type="date"
                  {...taxForm.register("activeFrom", { valueAsDate: true })}
                  className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                  style={{ borderColor: "var(--line)" }}
                />
              </label>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddTax(false)}
                  className="rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: "var(--line)" }}
                >
                  Cancel
                </button>
                <button
                  className="rounded-lg px-3 py-2 text-xs text-white"
                  style={{ background: "var(--accent)" }}
                >
                  Save rate
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
