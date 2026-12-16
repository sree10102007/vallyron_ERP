"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { usePermission } from "@/lib/permissions";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
type Project = { id: string; name: string; status: string; clientId: string | null; clientName: string | null; budgetPaise: number; startDate: string | null; endDate: string | null; taskCount: number };
type Client = { id: string; name: string; status: string };

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value / 100);

export default function ProjectsPage() {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const queryClient = useQueryClient();
  const canCreate = usePermission("projects", "create");
  const canEdit = usePermission("projects", "edit");
  const projects = useQuery({
    queryKey: ["projects", search],
    queryFn: async () => {
      const response = await fetch(`${api}/projects?page=1&pageSize=100&search=${encodeURIComponent(search)}`, { credentials: "include" });
      if (!response.ok) throw Error("Could not load projects");
      return (await response.json()) as { data: Project[] };
    },
  });
  const clients = useQuery({
    queryKey: ["project-clients"],
    queryFn: async () => {
      const response = await fetch(`${api}/clients?page=1&pageSize=100`, { credentials: "include" });
      if (!response.ok) throw Error("Could not load clients");
      return ((await response.json()) as { data: Client[] }).data.filter((client) => client.status === "active");
    },
  });
  const create = useMutation({
    mutationFn: async (form: HTMLFormElement) => {
      const data = new FormData(form);
      const budget = Number(data.get("budgetRupees") || 0);
      if (!Number.isFinite(budget) || budget < 0 || !Number.isInteger(Math.round(budget * 100))) throw Error("Enter a valid whole-paise budget");
      const response = await fetch(`${api}/projects`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: data.get("clientId") || undefined, name: data.get("name"), budgetPaise: Math.round(budget * 100), startDate: data.get("startDate") || undefined, endDate: data.get("endDate") || undefined }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(body?.error?.message ?? "Could not create project");
    },
    onSuccess: () => { setOpen(false); setNotice("Project created"); void queryClient.invalidateQueries({ queryKey: ["projects"] }); },
    onError: (error: Error) => setNotice(error.message),
  });
  return <main className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Delivery</p><h1 className="text-2xl font-semibold">Projects</h1><p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>Track client projects and their tasks.</p></div>{canCreate && <button onClick={() => setOpen(true)} className="button-primary"><Plus size={16} /> New project</button>}</div>
    {notice && <div className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--line)" }}>{notice}</div>}
    <div className="surface p-4"><div className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: "var(--bg)" }}><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects or clients" className="w-full bg-transparent text-sm outline-none" /></div></div>
    {projects.isLoading ? <div className="surface p-8 text-sm">Loading projects…</div> : projects.isError ? <div className="surface p-8 text-sm">Projects could not be loaded.</div> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{projects.data?.data.map((project) => <Link key={project.id} href={`/projects/${project.id}`} className="surface block p-5 transition hover:-translate-y-0.5"><div className="flex justify-between gap-3"><h2 className="font-medium">{project.name}</h2><span className="rounded-full px-2 py-1 text-[10px] capitalize" style={{ background: "var(--bg)" }}>{project.status}</span></div><p className="mt-2 text-xs" style={{ color: "var(--muted)" }}>{project.clientName ?? "No client association"}</p><div className="mt-5 flex justify-between text-xs" style={{ color: "var(--muted)" }}><span>{project.taskCount} task{project.taskCount === 1 ? "" : "s"}</span><span>{money(project.budgetPaise)}</span></div></Link>)}{projects.data?.data.length === 0 && <div className="surface col-span-full p-10 text-center text-sm">No projects match this search.</div>}</div>}
    {open && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><form onSubmit={(event) => { event.preventDefault(); create.mutate(event.currentTarget); }} className="surface w-full max-w-lg space-y-4 p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">New project</h2><button type="button" onClick={() => setOpen(false)}><X size={18} /></button></div><label className="block text-sm">Project name<input required name="name" minLength={2} maxLength={200} className="input mt-1 w-full" /></label><label className="block text-sm">Active client <select name="clientId" className="input mt-1 w-full"><option value="">No client association</option>{clients.data?.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label><label className="block text-sm">Budget (₹)<input name="budgetRupees" type="number" min="0" step="0.01" defaultValue="0" className="input mt-1 w-full" /></label><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Start date<input name="startDate" type="date" className="input mt-1 w-full" /></label><label className="block text-sm">Due date<input name="endDate" type="date" className="input mt-1 w-full" /></label></div><button disabled={create.isPending} className="button-primary w-full">{create.isPending ? "Creating…" : "Create project"}</button>{!canEdit && <p className="text-xs" style={{ color: "var(--muted)" }}>Project changes are available to users with project edit permission.</p>}</form></div>}
  </main>;
}
