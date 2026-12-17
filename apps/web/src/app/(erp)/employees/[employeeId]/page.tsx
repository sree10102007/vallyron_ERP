"use client";
import { EmployeeSocialLinks } from "@/components/employee-social-links";
import { API_BASE_URL } from "@/lib/api-url";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BriefcaseBusiness,
  Download,
  FileText,
  LockKeyhole,
  Paperclip,
  Pencil,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { createEmployeeSchema, type CreateEmployeeInput } from "@vallyron/shared";
import type { z } from "zod";
import { usePermission } from "@/lib/permissions";

const api = API_BASE_URL;
type Employee = {
  id: string;
  employeeCode: string;
  githubUsername: string | null;
  linkedinUrl: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: string;
  startDate: string;
  endDate: string | null;
  dateOfBirth: string | null;
  address: string | null;
  department: string | null;
  designation: string | null;
  departmentId: string | null;
  designationId: string | null;
  managerId: string | null;
  documents: {
    id: string;
    documentType: string;
    assetId: string;
    filename: string;
    uploadedBy: string | null;
    createdAt: string;
  }[];
};
type Salary = {
  id: string;
  amountPaise: number;
  payFrequency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
};
const inr = (p: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    p / 100,
  );
export default function EmployeeProfilePage() {
  const params = useParams<{ employeeId: string }>();
  const editRequested = useSearchParams().get("edit") === "1";
  const openedFromLink = useRef(false);
  const [tab, setTab] = useState("Personal");
  const [showSalary, setShowSalary] = useState(false);
  const [amount, setAmount] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [documentType, setDocumentType] = useState("Employment contract");
  const [documentError, setDocumentError] = useState("");
  const [documentUploading, setDocumentUploading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const documentInput = useRef<HTMLInputElement>(null);
  const canViewSalary = usePermission("payroll", "view"),
    canEditSalary = usePermission("payroll", "edit"),
    canEditEmployee = usePermission("employees", "edit");
  const qc = useQueryClient();
  const profileForm = useForm<z.input<typeof createEmployeeSchema>, unknown, CreateEmployeeInput>({
    resolver: zodResolver(createEmployeeSchema),
    defaultValues: { employeeCode: "", firstName: "", lastName: "", email: "", status: "active", startDate: new Date() },
  });
  const references = useQuery({
    queryKey: ["employee-refs"],
    queryFn: async () => {
      const response = await fetch(`${api}/employees/reference-data`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load departments");
      return (await response.json()) as { data: { departments: { id: string; name: string }[]; designations: { id: string; name: string; departmentId: string | null }[] } };
    },
  });
  const employee = useQuery({
    queryKey: ["employee", params.employeeId],
    queryFn: async () => {
      const r = await fetch(`${api}/employees/${params.employeeId}`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: Employee }).data;
    },
  });
  const salary = useQuery({
    queryKey: ["employee-salary", params.employeeId],
    enabled: canViewSalary,
    queryFn: async () => {
      const r = await fetch(`${api}/employees/${params.employeeId}/salary`, { credentials: "include" });
      if (!r.ok) throw Error();
      return ((await r.json()) as { data: Salary[] }).data;
    },
  });
  const saveSalary = useMutation({
    mutationFn: async () => {
      const r = await fetch(`${api}/employees/${params.employeeId}/salary`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountPaise: Math.round(Number(amount) * 100),
          effectiveFrom,
          payFrequency: "monthly",
        }),
      });
      if (!r.ok) throw Error();
      return r.json();
    },
    onSuccess: () => {
      setShowSalary(false);
      setAmount("");
      void qc.invalidateQueries({ queryKey: ["employee-salary", params.employeeId] });
    },
  });
  const saveProfile = useMutation({
    mutationFn: async (values: CreateEmployeeInput) => {
      const response = await fetch(`${api}/employees/${params.employeeId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) throw new Error("Could not save employee profile");
    },
    onSuccess: () => {
      setEditOpen(false);
      void qc.invalidateQueries({ queryKey: ["employee", params.employeeId] });
      void qc.invalidateQueries({ queryKey: ["employees"] });
    },
  });
  async function downloadDocument(assetId: string, filename: string) {
    const response = await fetch(`${api}/files/${assetId}`, { credentials: "include" });
    if (!response.ok) throw new Error("Only the uploader or a Super Admin can download this file");
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }
  const e = employee.data;
  const { reset } = profileForm;
  const profileValues = useMemo(() => e ? {
    employeeCode: e.employeeCode,
    githubUsername: e.githubUsername ?? "",
    linkedinUrl: e.linkedinUrl ?? "",
    firstName: e.firstName,
    lastName: e.lastName,
    email: e.email,
    phone: e.phone ?? "",
    dateOfBirth: e.dateOfBirth ? new Date(`${e.dateOfBirth}T00:00:00`) : undefined,
    address: e.address ?? "",
    departmentId: e.departmentId ?? undefined,
    designationId: e.designationId ?? undefined,
    managerId: e.managerId ?? undefined,
    status: e.status as CreateEmployeeInput["status"],
    startDate: new Date(`${e.startDate}T00:00:00`),
    endDate: e.endDate ? new Date(`${e.endDate}T00:00:00`) : undefined,
  } : undefined, [e]);
  useEffect(() => {
    if (!editRequested || !canEditEmployee || !profileValues || openedFromLink.current) return;
    openedFromLink.current = true;
    reset(profileValues);
    setEditOpen(true);
  }, [canEditEmployee, editRequested, profileValues, reset]);
  const tabs = ["Personal", "Job", "Salary", "Documents", "Attendance", "Leave"];
  return (
    <div>
      <Link
        href="/employees"
        className="mb-5 inline-flex items-center gap-2 text-xs"
        style={{ color: "var(--muted)" }}
      >
        <ArrowLeft size={14} />
        Employees
      </Link>
      {employee.isLoading ? (
        <div className="surface h-48 animate-pulse" />
      ) : !e ? (
        <div className="surface p-12 text-center text-sm">Couldn’t load employee profile.</div>
      ) : (
        <>
          <section className="surface flex flex-wrap items-center gap-4 p-5 sm:p-7">
            <span
              className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-medium"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
            >
              {e.firstName[0]}
              {e.lastName[0]}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {e.firstName} {e.lastName}
                </h1>
                <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] capitalize text-emerald-700">
                  {e.status}
                </span>
              </div>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                {e.designation || "Role not set"} · {e.department || "No department"} · {e.employeeCode}
              </p>
            </div>
            {canEditEmployee && (
              <button
                onClick={() => { reset(profileValues); setEditOpen(true); }}
                className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"
                style={{ borderColor: "var(--line)" }}
              >
                <Pencil size={14} /> Edit profile
              </button>
            )}
          </section>
          <div className="mt-5 flex gap-1 overflow-x-auto border-b" style={{ borderColor: "var(--line)" }}>
            {tabs
              .filter((x) => x !== "Salary" || canViewSalary)
              .map((x) => (
                <button
                  key={x}
                  onClick={() => setTab(x)}
                  className="whitespace-nowrap border-b-2 px-3 py-3 text-xs"
                  style={{
                    borderColor: tab === x ? "var(--accent)" : "transparent",
                    color: tab === x ? "var(--accent)" : "var(--muted)",
                  }}
                >
                  {x}
                </button>
              ))}
          </div>
          <div className="mt-5">
            {tab === "Personal" ? (
              <div className="surface p-5">
                <h2 className="text-sm font-semibold">Personal information</h2>
                <div className="mt-3"><EmployeeSocialLinks {...e} /></div>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  {[
                    ["Work email", e.email],
                    ["Phone", e.phone],
                    [
                      "Date of birth",
                      e.dateOfBirth ? new Date(e.dateOfBirth).toLocaleDateString("en-IN") : null,
                    ],
                    ["Address", e.address],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <p className="text-[10px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                        {k}
                      </p>
                      <p className="mt-1 text-xs">{v || "Not provided"}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : tab === "Job" ? (
              <div className="surface p-5">
                <h2 className="text-sm font-semibold">Job details</h2>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  {[
                    ["Department", e.department],
                    ["Designation", e.designation],
                    ["Employment status", e.status],
                    [
                      "Start date",
                      new Date(e.startDate).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      }),
                    ],
                    ["End date", e.endDate ? new Date(e.endDate).toLocaleDateString("en-IN") : null],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <p className="text-[10px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                        {k}
                      </p>
                      <p className="mt-1 text-xs capitalize">{v || "Not set"}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : tab === "Salary" ? (
              <div className="surface p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-sm font-semibold">Salary history</h2>
                    <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                      Private compensation details
                    </p>
                  </div>
                  {canEditSalary && (
                    <button
                      onClick={() => setShowSalary(true)}
                      className="rounded-lg px-3 py-2 text-xs text-white"
                      style={{ background: "var(--accent)" }}
                    >
                      Add salary record
                    </button>
                  )}
                </div>
                {salary.isError ? (
                  <div className="mt-5 flex items-center gap-2 text-xs text-rose-600">
                    <LockKeyhole size={15} />
                    Compensation access is restricted.
                  </div>
                ) : salary.data?.length ? (
                  <div className="mt-4 divide-y" style={{ borderColor: "var(--line)" }}>
                    {salary.data.map((x) => (
                      <div key={x.id} className="flex items-center gap-3 py-4">
                        <span
                          className="flex h-9 w-9 items-center justify-center rounded-lg"
                          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          <BriefcaseBusiness size={15} />
                        </span>
                        <span className="flex-1">
                          <strong className="text-sm">
                            {inr(x.amountPaise)}{" "}
                            <small className="font-normal" style={{ color: "var(--muted)" }}>
                              / month
                            </small>
                          </strong>
                          <small className="mt-1 block" style={{ color: "var(--muted)" }}>
                            Effective {new Date(x.effectiveFrom).toLocaleDateString("en-IN")}
                            {x.effectiveTo
                              ? ` to ${new Date(x.effectiveTo).toLocaleDateString("en-IN")}`
                              : " · Current"}
                          </small>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-12 text-center text-xs" style={{ color: "var(--muted)" }}>
                    No salary records available.
                  </p>
                )}
              </div>
            ) : tab === "Documents" ? (
              <div className="surface p-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold">Documents</h2>
                    <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                      Private personnel records, limited to the uploader and Super Admin.
                    </p>
                  </div>
                  {canEditEmployee && (
                    <div className="flex items-center gap-2">
                      <select
                        value={documentType}
                        onChange={(event) => setDocumentType(event.target.value)}
                        className="h-9 rounded-lg border bg-[var(--panel)] px-2 text-xs"
                        style={{ borderColor: "var(--line)" }}
                      >
                        {[
                          "Employment contract",
                          "Identity document",
                          "Tax document",
                          "Education certificate",
                          "Other",
                        ].map((type) => (
                          <option key={type}>{type}</option>
                        ))}
                      </select>
                      <input
                        ref={documentInput}
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                        className="hidden"
                        onChange={async (event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (!file) return;
                          setDocumentUploading(true);
                          setDocumentError("");
                          try {
                            const data = new FormData();
                            data.append("file", file);
                            data.append("documentType", documentType);
                            const response = await fetch(`${api}/employees/${params.employeeId}/documents`, {
                              method: "POST",
                              credentials: "include",
                              body: data,
                            });
                            if (!response.ok)
                              throw new Error("Upload failed. Choose a PDF, JPEG or PNG under 10 MB.");
                            await qc.invalidateQueries({ queryKey: ["employee", params.employeeId] });
                          } catch (error) {
                            setDocumentError(error instanceof Error ? error.message : "Upload failed");
                          } finally {
                            setDocumentUploading(false);
                          }
                        }}
                      />
                      <button
                        onClick={() => documentInput.current?.click()}
                        className="flex h-9 items-center gap-2 rounded-lg px-3 text-xs text-white"
                        style={{ background: "var(--accent)" }}
                      >
                        <Paperclip size={14} />
                        Upload
                      </button>
                    </div>
                  )}
                </div>
                {documentUploading && (
                  <p className="mt-3 text-xs" style={{ color: "var(--muted)" }}>
                    Uploading document…
                  </p>
                )}
                {documentError && (
                  <p role="alert" className="mt-3 text-xs text-rose-600">
                    {documentError}
                  </p>
                )}
                {e.documents.length ? (
                  <div className="mt-4 space-y-2">
                    {e.documents.map((x) => (
                      <div
                        key={x.id}
                        className="flex items-center gap-3 rounded-lg p-3"
                        style={{ background: "var(--bg)" }}
                      >
                        <FileText size={15} />
                        <span className="min-w-0 flex-1 text-xs">
                          {x.documentType}
                          <span className="mt-1 block truncate" style={{ color: "var(--muted)" }}>
                            {x.filename} ·{" "}
                            {new Date(x.createdAt).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </span>
                        <button
                          onClick={() =>
                            void downloadDocument(x.assetId, x.filename).catch((error) =>
                              setDocumentError(error.message),
                            )
                          }
                          aria-label={`Download ${x.filename}`}
                          className="rounded-md p-2"
                        >
                          <Download size={14} />
                        </button>
                        {canEditEmployee && (
                          <button
                            onClick={async () => {
                              const response = await fetch(
                                `${api}/employees/${params.employeeId}/documents/${x.id}`,
                                { method: "DELETE", credentials: "include" },
                              );
                              if (response.ok)
                                void qc.invalidateQueries({ queryKey: ["employee", params.employeeId] });
                            }}
                            aria-label="Archive document"
                            className="rounded-md p-2 text-rose-600"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-12 text-center">
                    <FileText size={22} className="mx-auto" style={{ color: "var(--muted)" }} />
                    <p className="mt-3 text-xs" style={{ color: "var(--muted)" }}>
                      Employee documents will appear here.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="surface flex flex-col items-center p-12 text-center">
                <Users size={24} style={{ color: "var(--accent)" }} />
                <p className="mt-3 text-sm font-medium">{tab} is coming soon</p>
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  Attendance and leave tools are planned for Phase 2.
                </p>
              </div>
            )}
          </div>
        </>
      )}
      {showSalary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              saveSalary.mutate();
            }}
            className="surface w-full max-w-md p-6"
          >
            <h2 className="text-lg font-semibold">Add salary record</h2>
            <label className="mt-5 block text-xs font-medium">
              Monthly salary (₹)
              <input
                required
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(ev) => setAmount(ev.target.value)}
                className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                style={{ borderColor: "var(--line)" }}
              />
            </label>
            <label className="mt-4 block text-xs font-medium">
              Effective from
              <input
                required
                type="date"
                value={effectiveFrom}
                onChange={(ev) => setEffectiveFrom(ev.target.value)}
                className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs"
                style={{ borderColor: "var(--line)" }}
              />
            </label>
            {saveSalary.isError && <p className="mt-3 text-xs text-rose-600">Couldn’t save salary record.</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSalary(false)}
                className="rounded-lg border px-3 py-2 text-xs"
                style={{ borderColor: "var(--line)" }}
              >
                Cancel
              </button>
              <button
                className="rounded-lg px-3 py-2 text-xs text-white"
                style={{ background: "var(--accent)" }}
              >
                Save salary
              </button>
            </div>
          </form>
        </div>
      )}
      <AnimatePresence>
        {editOpen && (
          <motion.div className="fixed inset-0 z-50 flex justify-end bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setEditOpen(false); }}>
            <motion.section initial={{ x: 480 }} animate={{ x: 0 }} exit={{ x: 480 }} className="h-full w-full max-w-[520px] overflow-y-auto bg-[var(--panel)] p-6 shadow-2xl">
              <div className="flex items-start justify-between"><div><p className="text-xs" style={{ color: "var(--muted)" }}>People</p><h2 className="mt-1 text-xl font-semibold">Edit employee profile</h2></div><button onClick={() => setEditOpen(false)} aria-label="Close edit profile"><X size={17} /></button></div>
              <form onSubmit={profileForm.handleSubmit((values) => saveProfile.mutate(values))} className="mt-6 space-y-4">
                {([["employeeCode", "Employee ID"], ["firstName", "First name"], ["lastName", "Last name"], ["email", "Work email"], ["phone", "Phone"], ["githubUsername", "GitHub username"], ["linkedinUrl", "LinkedIn profile URL"]] as const).map(([field, label]) => <label key={field} className="block text-xs font-medium">{label}<input {...profileForm.register(field)} className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs" style={{ borderColor: "var(--line)" }} />{profileForm.formState.errors[field] && <small className="text-rose-600">{profileForm.formState.errors[field]?.message}</small>}</label>)}
                <label className="block text-xs font-medium">Department<select {...profileForm.register("departmentId")} className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs" style={{ borderColor: "var(--line)" }}><option value="">Unassigned</option>{references.data?.data.departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <label className="block text-xs font-medium">Designation<select {...profileForm.register("designationId")} className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs" style={{ borderColor: "var(--line)" }}><option value="">Unassigned</option>{references.data?.data.designations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <label className="block text-xs font-medium">Employment status<select {...profileForm.register("status")} className="mt-2 h-10 w-full rounded-lg border bg-[var(--panel)] px-3 text-xs" style={{ borderColor: "var(--line)" }}>{["onboarding", "active", "offboarding", "inactive"].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
                <label className="block text-xs font-medium">Start date<input type="date" {...profileForm.register("startDate", { valueAsDate: true })} className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs" style={{ borderColor: "var(--line)" }} /></label>
                <label className="block text-xs font-medium">End date<input type="date" {...profileForm.register("endDate", { setValueAs: (value) => value ? new Date(`${value}T00:00:00`) : undefined })} className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs" style={{ borderColor: "var(--line)" }} /></label>
                <label className="block text-xs font-medium">Date of birth<input type="date" {...profileForm.register("dateOfBirth", { setValueAs: (value) => value ? new Date(`${value}T00:00:00`) : undefined })} className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs" style={{ borderColor: "var(--line)" }} /></label>
                <label className="block text-xs font-medium">Address<textarea rows={3} {...profileForm.register("address")} className="mt-2 w-full rounded-lg border bg-transparent p-3 text-xs" style={{ borderColor: "var(--line)" }} /></label>
                {saveProfile.isError && <p role="alert" className="text-xs text-rose-600">{saveProfile.error.message}</p>}
                <div className="sticky bottom-0 -mx-6 flex justify-end gap-2 border-t bg-[var(--panel)] px-6 py-4" style={{ borderColor: "var(--line)" }}><button type="button" onClick={() => setEditOpen(false)} className="rounded-lg border px-4 py-2 text-xs" style={{ borderColor: "var(--line)" }}>Cancel</button><button disabled={saveProfile.isPending} className="rounded-lg px-4 py-2 text-xs text-white disabled:opacity-50" style={{ background: "var(--accent)" }}>{saveProfile.isPending ? "Saving…" : "Save profile"}</button></div>
              </form>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
