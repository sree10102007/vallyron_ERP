"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
type Task = { id: string; title: string; status: string; dueDate: string | null; projectId: string; projectName: string; assigneeFirstName: string | null; assigneeLastName: string | null };

export default function TasksPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const tasks = useQuery({ queryKey: ["tasks", search, status], queryFn: async () => { const params = new URLSearchParams({ page: "1", pageSize: "100", search }); if (status) params.set("status", status); const r = await fetch(`${api}/tasks?${params}`, { credentials: "include" }); if (!r.ok) throw Error(); return (await r.json()) as { data: Task[] }; } });
  return <main className="space-y-5"><div><p className="eyebrow">Delivery</p><h1 className="text-2xl font-semibold">Tasks</h1><p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>All tasks from active projects.</p></div><div className="surface flex flex-wrap gap-3 p-4"><div className="flex min-w-56 flex-1 items-center gap-2 rounded-lg px-3 py-2" style={{ background: "var(--bg)" }}><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tasks or projects" className="w-full bg-transparent text-sm outline-none" /></div><input value={status} onChange={(e) => setStatus(e.target.value)} maxLength={30} placeholder="Filter by status" className="input" /></div>{tasks.isLoading ? <div className="surface p-8 text-sm">Loading tasks…</div> : tasks.isError ? <div className="surface p-8 text-sm">Tasks could not be loaded.</div> : <div className="surface overflow-hidden"><table className="w-full text-left text-sm"><thead style={{ background: "var(--bg)", color: "var(--muted)" }}><tr><th className="px-4 py-3 font-medium">Task</th><th className="px-4 py-3 font-medium">Project</th><th className="px-4 py-3 font-medium">Assignee</th><th className="px-4 py-3 font-medium">Due</th><th className="px-4 py-3 font-medium">Status</th></tr></thead><tbody>{tasks.data?.data.map((task) => <tr key={task.id} className="border-t" style={{ borderColor: "var(--line)" }}><td className="px-4 py-3 font-medium">{task.title}</td><td className="px-4 py-3"><Link href={`/projects/${task.projectId}`} className="hover:text-[var(--accent)]">{task.projectName}</Link></td><td className="px-4 py-3">{task.assigneeFirstName ? `${task.assigneeFirstName} ${task.assigneeLastName ?? ""}` : "Unassigned"}</td><td className="px-4 py-3">{task.dueDate ? new Date(task.dueDate).toLocaleDateString("en-IN") : "—"}</td><td className="px-4 py-3"><span className="rounded-full px-2 py-1 text-[10px] capitalize" style={{ background: "var(--bg)" }}>{task.status}</span></td></tr>)}{tasks.data?.data.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center" style={{ color: "var(--muted)" }}>No tasks match this search.</td></tr>}</tbody></table></div>}</main>;
}
