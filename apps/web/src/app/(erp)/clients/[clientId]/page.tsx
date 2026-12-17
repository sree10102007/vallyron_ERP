"use client";
import { API_BASE_URL } from "@/lib/api-url";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Building2, Download, FileText, Mail, Paperclip, Phone, Plus, X } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { createClientContactSchema, createClientNoteSchema } from "@vallyron/shared";
import type { z } from "zod";
import { usePermission } from "@/lib/permissions";
const api = API_BASE_URL;
type Client = {
  id: string;
  name: string;
  status: string;
  industry: string | null;
  email: string | null;
  phone: string | null;
  gstin: string | null;
  pan: string | null;
  billingAddress: string | null;
  contacts: { id: string; name: string; title: string | null; email: string | null; phone: string | null }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    issueDate: string;
    dueDate: string;
    status: string;
    totalPaise: number;
    paidPaise: number;
  }[];
  payments: {
    id: string;
    receivedAt: string;
    method: string;
    amountPaise: number;
    reference: string | null;
  }[];
  notes: { id: string; createdAt: string; body: string }[];
  files: {
    id: string;
    assetId: string;
    name: string;
    filename: string;
    mimeType: string;
    createdAt: string;
  }[];
  activity: { id: string; action: string; summary: string; createdAt: string; actorName: string | null }[];
};
const inr = (p: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    p / 100,
  );
export default function ClientProfilePage() {
  const params = useParams<{ clientId: string }>();
  const [tab, setTab] = useState("Overview");
  const [contactOpen, setContactOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const canAssign = usePermission("projects", "create");
  const canEdit = usePermission("clients", "edit");
  const contactForm = useForm<
    z.input<typeof createClientContactSchema>,
    unknown,
    z.output<typeof createClientContactSchema>
  >({
    resolver: zodResolver(createClientContactSchema),
    defaultValues: { name: "", title: "", email: "", phone: "", isPrimary: false },
  });
  const noteForm = useForm<
    z.input<typeof createClientNoteSchema>,
    unknown,
    z.output<typeof createClientNoteSchema>
  >({
    resolver: zodResolver(createClientNoteSchema),
    defaultValues: { body: "" },
  });
  const q = useQuery({
    queryKey: ["client", params.clientId],
    queryFn: async () => {
      const r = await fetch(`${api}/clients/${params.clientId}`, { credentials: "include" });
      if (!r.ok) throw Error("Could not load client");
      return ((await r.json()) as { data: Client }).data;
    },
  });
  const addContact = useMutation({
    mutationFn: async (values: z.output<typeof createClientContactSchema>) => {
      const response = await fetch(`${api}/clients/${params.clientId}/contacts`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) throw new Error("Could not save contact");
    },
    onSuccess: () => {
      setContactOpen(false);
      contactForm.reset();
      void qc.invalidateQueries({ queryKey: ["client", params.clientId] });
    },
  });
  const addNote = useMutation({
    mutationFn: async (values: z.output<typeof createClientNoteSchema>) => {
      const response = await fetch(`${api}/clients/${params.clientId}/notes`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) throw new Error("Could not save note");
    },
    onSuccess: () => {
      noteForm.reset();
      void qc.invalidateQueries({ queryKey: ["client", params.clientId] });
    },
  });
  const removeContact = useMutation({
    mutationFn: async (contactId: string) => {
      const response = await fetch(`${api}/clients/${params.clientId}/contacts/${contactId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Could not archive contact");
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["client", params.clientId] }),
  });
  async function downloadFile(assetId: string, filename: string) {
    const response = await fetch(`${api}/files/${assetId}`, { credentials: "include" });
    if (!response.ok) throw new Error("Only the uploader or a Super Admin can download this file");
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }
  const c = q.data;
  const tabs = ["Overview", "Contacts", "Projects", "Invoices", "Payments", "Notes", "Files", "Activity"];
  return (
    <div>
      <Link
        href="/clients"
        className="mb-5 inline-flex items-center gap-2 text-xs"
        style={{ color: "var(--muted)" }}
      >
        <ArrowLeft size={14} />
        Clients
      </Link>
      {q.isLoading ? (
        <div className="surface h-48 animate-pulse" />
      ) : !c ? (
        <div className="surface p-12 text-center text-sm">Couldn’t load this client.</div>
      ) : (
        <>
          <section className="surface flex flex-wrap items-center gap-4 p-5 sm:p-7">
            <span
              className="flex h-14 w-14 items-center justify-center rounded-2xl"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
            >
              <Building2 size={24} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-2xl font-semibold tracking-tight">{c.name}</h1>
                <span className="rounded-full bg-violet-50 px-2 py-1 text-[10px] capitalize text-violet-700">
                  {c.status}
                </span>
              </div>
              <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                {c.industry || "Industry not set"}
                {c.billingAddress ? ` · ${c.billingAddress}` : ""}
              </p>
            </div>
            {canAssign && <Link href={`/my-work?client=${c.id}&kind=call`} className="rounded-lg border px-3 py-2 text-xs">Assign a call</Link>}
            {c.email && (
              <a
                href={`mailto:${c.email}`}
                className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"
                style={{ borderColor: "var(--line)" }}
              >
                <Mail size={14} />
                Email
              </a>
            )}
          </section>
          <div className="mt-5 flex gap-1 overflow-x-auto border-b" style={{ borderColor: "var(--line)" }}>
            {tabs.map((x) => (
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
            {tab === "Overview" ? (
              <div className="grid gap-4 lg:grid-cols-3">
                <div className="surface p-5 lg:col-span-2">
                  <h2 className="text-sm font-semibold">Client details</h2>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {[
                      ["GSTIN", c.gstin],
                      ["PAN", c.pan],
                      ["Email", c.email],
                      ["Phone", c.phone],
                      ["Billing address", c.billingAddress],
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
                <div className="surface p-5">
                  <h2 className="text-sm font-semibold">At a glance</h2>
                  <p className="mt-5 text-xs" style={{ color: "var(--muted)" }}>
                    Invoices
                  </p>
                  <p className="mt-1 text-xl font-semibold">{c.invoices.length}</p>
                  <p className="mt-4 text-xs" style={{ color: "var(--muted)" }}>
                    Payments
                  </p>
                  <p className="mt-1 text-xl font-semibold">{c.payments.length}</p>
                </div>
              </div>
            ) : tab === "Contacts" ? (
              <div className="space-y-4">
                {canEdit && (
                  <button
                    onClick={() => setContactOpen(!contactOpen)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    <Plus size={14} />
                    Add contact
                  </button>
                )}
                {contactOpen && (
                  <form
                    onSubmit={contactForm.handleSubmit((values) => addContact.mutate(values))}
                    className="surface grid gap-3 p-4 sm:grid-cols-2"
                  >
                    {(
                      [
                        ["name", "Name"],
                        ["title", "Title"],
                        ["email", "Email"],
                        ["phone", "Phone"],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field} className="text-xs font-medium">
                        {label}
                        <input
                          {...contactForm.register(field)}
                          className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3"
                          style={{ borderColor: "var(--line)" }}
                        />
                        {contactForm.formState.errors[field] && (
                          <small className="text-rose-600">
                            {contactForm.formState.errors[field]?.message}
                          </small>
                        )}
                      </label>
                    ))}
                    <div className="flex items-center justify-between sm:col-span-2">
                      <label className="flex items-center gap-2 text-xs">
                        <input type="checkbox" {...contactForm.register("isPrimary")} />
                        Primary contact
                      </label>
                      <button
                        disabled={addContact.isPending}
                        className="rounded-lg px-4 py-2 text-xs text-white"
                        style={{ background: "var(--accent)" }}
                      >
                        Save contact
                      </button>
                    </div>
                  </form>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  {c.contacts.map((x) => (
                    <div className="surface p-4" key={x.id}>
                      <div className="flex items-start justify-between">
                        <p className="text-sm font-semibold">
                          {x.name}
                          {(x as typeof x & { isPrimary?: boolean }).isPrimary && (
                            <span className="ml-2 text-[10px]" style={{ color: "var(--accent)" }}>
                              Primary
                            </span>
                          )}
                        </p>
                        {canEdit && (
                          <button
                            aria-label="Archive contact"
                            onClick={() => removeContact.mutate(x.id)}
                            className="text-[10px] text-rose-600"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                        {x.title}
                      </p>
                      <div className="mt-4 space-y-2 text-xs">
                        {x.email && (
                          <p>
                            <Mail className="mr-2 inline" size={13} />
                            {x.email}
                          </p>
                        )}
                        {x.phone && (
                          <p>
                            <Phone className="mr-2 inline" size={13} />
                            {x.phone}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                  {!c.contacts.length && (
                    <div className="surface p-8 text-center text-xs" style={{ color: "var(--muted)" }}>
                      No contacts yet. Add the people you work with at this client.
                    </div>
                  )}
                </div>
              </div>
            ) : tab === "Invoices" ? (
              <div className="surface divide-y" style={{ borderColor: "var(--line)" }}>
                {c.invoices.map((x) => (
                  <div key={x.id} className="flex items-center gap-3 p-4">
                    <FileText size={16} style={{ color: "var(--accent)" }} />
                    <span className="flex-1 text-xs font-medium">
                      {x.invoiceNumber}
                      <span className="mt-1 block font-normal capitalize" style={{ color: "var(--muted)" }}>
                        {x.status} · Due {new Date(x.dueDate).toLocaleDateString("en-IN")}
                      </span>
                    </span>
                    <span className="text-xs font-medium">{inr(x.totalPaise)}</span>
                  </div>
                ))}
                {!c.invoices.length && (
                  <p className="p-8 text-center text-xs" style={{ color: "var(--muted)" }}>
                    No invoices recorded.
                  </p>
                )}
              </div>
            ) : tab === "Payments" ? (
              <div className="surface divide-y" style={{ borderColor: "var(--line)" }}>
                {c.payments.map((x) => (
                  <div key={x.id} className="flex items-center gap-3 p-4">
                    <span className="flex-1 text-xs font-medium">
                      {x.reference || x.method}
                      <span className="mt-1 block font-normal" style={{ color: "var(--muted)" }}>
                        {new Date(x.receivedAt).toLocaleDateString("en-IN")}
                      </span>
                    </span>
                    <span className="text-xs font-medium">{inr(x.amountPaise)}</span>
                  </div>
                ))}
                {!c.payments.length && (
                  <p className="p-8 text-center text-xs" style={{ color: "var(--muted)" }}>
                    No payments recorded.
                  </p>
                )}
              </div>
            ) : tab === "Notes" ? (
              <div className="space-y-3">
                {canEdit && (
                  <form
                    onSubmit={noteForm.handleSubmit((values) => addNote.mutate(values))}
                    className="surface p-4"
                  >
                    <label className="block text-xs font-medium">
                      Add a note
                      <textarea
                        {...noteForm.register("body")}
                        rows={3}
                        placeholder="Record a useful client detail..."
                        className="mt-2 w-full rounded-lg border bg-transparent p-3 text-xs"
                        style={{ borderColor: "var(--line)" }}
                      />
                    </label>
                    <div className="mt-3 flex justify-end">
                      <button
                        disabled={addNote.isPending}
                        className="rounded-lg px-4 py-2 text-xs text-white"
                        style={{ background: "var(--accent)" }}
                      >
                        Save note
                      </button>
                    </div>
                  </form>
                )}
                {c.notes.map((x) => (
                  <article key={x.id} className="surface p-4">
                    <p className="text-xs leading-5">{x.body}</p>
                    <p className="mt-2 text-[10px]" style={{ color: "var(--muted)" }}>
                      {new Date(x.createdAt).toLocaleDateString("en-IN")}
                    </p>
                  </article>
                ))}
                {!c.notes.length && (
                  <div className="surface p-10 text-center text-xs" style={{ color: "var(--muted)" }}>
                    No notes yet.
                  </div>
                )}
              </div>
            ) : tab === "Files" ? (
              <div className="surface divide-y" style={{ borderColor: "var(--line)" }}>
                {canEdit && (
                  <div className="flex items-center justify-between p-4">
                    <span className="text-xs" style={{ color: "var(--muted)" }}>
                      Private files · PDF, JPEG or PNG · up to 10 MB
                    </span>
                    <input
                      ref={fileInput}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      className="hidden"
                      onChange={async (event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        setUploading(true);
                        setFileError("");
                        try {
                          const data = new FormData();
                          data.append("file", file);
                          const response = await fetch(`${api}/clients/${params.clientId}/files`, {
                            method: "POST",
                            credentials: "include",
                            body: data,
                          });
                          if (!response.ok)
                            throw new Error("Upload failed. Choose a PDF, JPEG or PNG under 10 MB.");
                          await qc.invalidateQueries({ queryKey: ["client", params.clientId] });
                        } catch (error) {
                          setFileError(error instanceof Error ? error.message : "Upload failed");
                        } finally {
                          setUploading(false);
                        }
                      }}
                    />
                    <button
                      onClick={() => fileInput.current?.click()}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-white"
                      style={{ background: "var(--accent)" }}
                    >
                      <Paperclip size={14} />
                      Upload file
                    </button>
                  </div>
                )}
                {uploading && (
                  <p className="p-3 text-xs" style={{ color: "var(--muted)" }}>
                    Uploading file…
                  </p>
                )}
                {fileError && (
                  <p role="alert" className="p-3 text-xs text-rose-600">
                    {fileError}
                  </p>
                )}
                {c.files.map((file) => (
                  <div key={file.id} className="flex items-center gap-3 p-4">
                    <FileText size={16} style={{ color: "var(--accent)" }} />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium">
                      {file.name}
                      <span className="mt-1 block font-normal" style={{ color: "var(--muted)" }}>
                        {new Date(file.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    </span>
                    <button
                      onClick={() =>
                        void downloadFile(file.assetId, file.filename).catch((error) =>
                          setFileError(error.message),
                        )
                      }
                      className="rounded-md p-2"
                      aria-label={`Download ${file.name}`}
                    >
                      <Download size={15} />
                    </button>
                  </div>
                ))}
                {!c.files.length && (
                  <p className="p-8 text-center text-xs" style={{ color: "var(--muted)" }}>
                    No client files yet.
                  </p>
                )}
              </div>
            ) : tab === "Activity" ? (
              <div className="surface divide-y" style={{ borderColor: "var(--line)" }}>
                {c.activity.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-3 p-4">
                    <span className="mt-1 h-2 w-2 rounded-full" style={{ background: "var(--accent)" }} />
                    <div className="flex-1">
                      <p className="text-xs">{entry.summary}</p>
                      <p className="mt-1 text-[10px]" style={{ color: "var(--muted)" }}>
                        {entry.actorName ?? "System"} · {new Date(entry.createdAt).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>
                ))}
                {!c.activity.length && (
                  <p className="p-8 text-center text-xs" style={{ color: "var(--muted)" }}>
                    Activity will appear as this client record changes.
                  </p>
                )}
              </div>
            ) : tab === "Projects" ? (
              <div className="surface p-10 text-center text-xs" style={{ color: "var(--muted)" }}>
                Projects and tasks are planned for Phase 2.
              </div>
            ) : (
              <div className="surface p-10 text-center text-xs" style={{ color: "var(--muted)" }}>
                {tab} will show here as related records are added.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
