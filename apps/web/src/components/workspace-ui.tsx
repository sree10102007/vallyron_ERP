"use client";
import { API_BASE_URL } from "@/lib/api-url";
import { HomeAttendance } from "@/components/home-attendance";
import { quoteForDay } from "@/lib/daily-quotes";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePermission } from "@/lib/permissions";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Circle, CircleCheck, Clock3, ExternalLink, FolderKanban, Link2, MessageSquareText, Pencil, Plus, Send, Trash2, Users } from "lucide-react";

const API = API_BASE_URL;
type Row = Record<string, any>;
async function api(path: string, init?: RequestInit) {
  const response = await fetch(`${API}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error?.message ?? result?.message ?? "Something went wrong. Try again.");
  return result;
}
const dateLabel = (value?: string | null) => value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "No due date";
const timeLabel = (value?: string | null) => value ? new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
const statusLabel = (value?: string | null) => (value ?? "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const field = "h-10 w-full rounded-lg border bg-transparent px-3 text-sm outline-none focus:border-[var(--accent)]";
const button = "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 text-sm font-medium text-white transition hover:brightness-95 disabled:opacity-50";
const secondaryButton = "inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition hover:bg-black/[.03] dark:hover:bg-white/[.04]";
const card = "surface p-4 sm:p-5";
const muted = { color: "var(--muted)" } as const;

function Heading({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-[26px] font-semibold tracking-[-.035em]">{title}</h1>{description && <p className="mt-1.5 text-sm" style={muted}>{description}</p>}</div>{actions}</div>;
}
function Empty({ title, detail, action }: { title: string; detail: string; action?: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed px-5 py-10 text-center" style={{ borderColor: "var(--line)" }}><p className="text-sm font-medium">{title}</p><p className="mx-auto mt-1 max-w-sm text-xs leading-5" style={muted}>{detail}</p>{action && <div className="mt-4">{action}</div>}</div>;
}
function Status({ value }: { value: string }) {
  const tone = value === "done" || value === "complete" || value === "on_track" ? "var(--green)" : value === "blocked" || value === "off_track" ? "#d34d4d" : value === "at_risk" || value === "in_progress" ? "#b7791f" : "var(--muted)";
  return <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium capitalize" style={{ color: tone, background: `color-mix(in srgb, ${tone} 11%, transparent)` }}>{statusLabel(value)}</span>;
}
function ErrorLine({ message }: { message: string }) { return <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{message}</p>; }

export function HomeWorkspace({ name }: { name?: string }) {
  const [quote, setQuote] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refreshQuote() {
      const now = new Date();
      setQuote(quoteForDay(now));
      const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(refreshQuote, nextDay.getTime() - now.getTime());
    }
    refreshQuote();
    return () => clearTimeout(timer);
  }, []);

  const [data, setData] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => { const result = await api("/home"); setData(result.data); }, []);
  useEffect(() => { void refresh().catch((e: Error) => setError(e.message)); }, [refresh]);
  async function postUpdate(form: HTMLFormElement) {
    const values = new FormData(form);
    setBusy(true); setError("");
    try { await api("/activity", { method: "POST", body: JSON.stringify({ summary: values.get("summary"), kind: values.get("kind"), body: values.get("body") || undefined }) }); form.reset(); await refresh(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <div>
    <Heading title={name ? `Welcome, ${name}` : "Welcome to Vallyron"}
      actions={<Link href="/my-work" className={button}><Plus size={15} /> Add a todo</Link>} />
    <HomeAttendance />
    <section aria-labelledby="daily-quote" className={`${card} mb-5 border-l-4 border-l-[var(--accent)]`}>
      <h2 id="daily-quote" className="text-xs font-medium" style={muted}>Quote of the day</h2>
      <blockquote className="mt-1.5 min-h-6 text-sm leading-6">{quote && <q>{quote}</q>}</blockquote>
    </section>
    {!data && !error && <p role="status" className="py-12 text-center text-sm" style={muted}>Loading your workspace…</p>}
    {error && <div className="mb-4"><ErrorLine message={error}/></div>}
    {data && <>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Link href="/my-work" className={`${card} flex items-center gap-3 transition hover:bg-black/[.02] dark:hover:bg-white/[.02]`}><span className="rounded-lg p-2" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><CircleCheck size={18}/></span><span><span className="block text-xl font-semibold">{data.openTaskCount}</span><span className="text-xs" style={muted}>Open items assigned to you</span></span></Link>
        <Link href="/messages" className={`${card} flex items-center gap-3 transition hover:bg-black/[.02] dark:hover:bg-white/[.02]`}><span className="rounded-lg p-2" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><MessageSquareText size={18}/></span><span><span className="block text-xl font-semibold">{data.messages.length}</span><span className="text-xs" style={muted}>Recent messages</span></span></Link>
        <div className={`${card} flex items-center gap-3`}><span className="rounded-lg p-2" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Bell size={18}/></span><span><span className="block text-xl font-semibold">{data.unreadCount}</span><span className="text-xs" style={muted}>Unread notifications</span></span></div>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.85fr)]">
        <div className="space-y-4">
          <section className={card}>
            <div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-semibold">Your open work</h2><p className="mt-1 text-xs" style={muted}>The next actions assigned to you</p></div><Link href="/my-work" className="text-xs font-medium" style={{ color: "var(--accent)" }}>View all <ArrowRight className="ml-1 inline" size={13}/></Link></div>
            {data.tasks.length ? <div className="divide-y" style={{ borderColor: "var(--line)" }}>{data.tasks.map((task: Row) => <Link key={task.id} href={`/my-work?task=${task.id}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"><Circle size={16} style={{ color: "var(--muted)" }}/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{task.title}</span><span className="mt-1 block truncate text-xs" style={muted}>{task.projectName ?? "Personal todo"}{task.dueDate ? ` · Due ${dateLabel(task.dueDate)}` : ""}</span></span><Status value={task.status}/></Link>)}</div> : <Empty title="You’re clear for now" detail="New work assigned to you will show up here."/>}
          </section>
          <section className={card}>
            <div className="mb-4"><h2 className="text-sm font-semibold">Your recent activity</h2><p className="mt-1 text-xs" style={muted}>A running record of what you’ve moved forward</p></div>
            <form onSubmit={(e) => { e.preventDefault(); void postUpdate(e.currentTarget); }} className="mb-4 rounded-lg border p-3" style={{ borderColor: "var(--line)" }}>
              <div className="flex flex-col gap-2 sm:flex-row"><input name="summary" aria-label="Update summary" required maxLength={200} placeholder="What did you move forward today?" className={`${field} flex-1`}/><select name="kind" aria-label="Update type" className={`${field} sm:w-36`}><option value="update">Progress</option><option value="blocker">Blocker</option><option value="decision">Decision</option><option value="note">Note</option></select><button disabled={busy} className={button}><Send size={14}/> Post</button></div>
              {error && <div className="mt-3"><ErrorLine message={error}/></div>}
            </form>
            {data.activities.length ? <div className="space-y-4">{data.activities.slice(0, 6).map((item: Row) => <div key={item.id} className="flex gap-3"><span className="mt-0.5 rounded-full p-1.5" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Activity size={14}/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{item.summary}</p><time className="text-[11px]" style={muted}>{timeLabel(item.createdAt)}</time></div>{item.body && <p className="mt-1 text-xs leading-5" style={muted}>{item.body}</p>}{item.projectName && <p className="mt-1 text-[11px]" style={{ color: "var(--accent)" }}>{item.projectName}</p>}</div></div>)}</div> : <Empty title="Your timeline starts here" detail="Post a short progress update, decision or blocker as you work."/>}
          </section>
        </div>
        <div className="space-y-4">
          <section className={card}><div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-semibold">Team messages & notes</h2><p className="mt-1 text-xs" style={muted}>Recent conversations that need your context</p></div><Link href="/messages" className="text-xs font-medium" style={{ color: "var(--accent)" }}>Open messages</Link></div>
            {data.messages.length ? <div className="space-y-3">{data.messages.slice(0, 5).map((message: Row) => <Link key={message.id} href={message.channel === "project" && message.projectId ? `/projects/${message.projectId}` : "/messages"} className="block rounded-lg border p-3 transition hover:bg-black/[.02] dark:hover:bg-white/[.02]" style={{ borderColor: "var(--line)" }}><div className="flex justify-between gap-2"><p className="text-xs font-medium">{message.authorName ?? "Teammate"}</p><span className="text-[10px]" style={muted}>{message.channel === "project" ? message.projectName : message.channel === "direct" ? "Direct note" : `# ${message.channel}`}</span></div><p className="mt-1 line-clamp-3 text-xs leading-5">{message.body}</p><time className="mt-2 block text-[10px]" style={muted}>{timeLabel(message.createdAt)}</time></Link>)}</div> : <Empty title="No recent messages" detail="Team, project and direct messages will appear here."/>}
          </section>
          <section className={card}><div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-semibold">Notifications</h2><p className="mt-1 text-xs" style={muted}>Assignments and updates that need your attention</p></div></div>
            {data.notifications.length ? <div className="space-y-3">{data.notifications.map((item: Row) => <Link key={item.id} href={item.href ?? "/home"} className="flex gap-3 rounded-lg p-2 hover:bg-black/[.03] dark:hover:bg-white/[.04]"><span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]"/><span><span className="block text-xs font-medium">{item.title}</span>{item.body && <span className="mt-1 block text-xs leading-5" style={muted}>{item.body}</span>}<span className="mt-1 block text-[10px]" style={muted}>{timeLabel(item.createdAt)}</span></span></Link>)}</div> : <Empty title="You’re all caught up" detail="New assignments, direct notes and project updates will appear here."/>}
          </section>
        </div>
      </div>
    </>}
  </div>;
}

type AssignmentOption = { id: string; name: string };
type Assignment = {
  id: string;
  title: string;
  description: string | null;
  kind: string;
  status: string;
  priority: string;
  dueDate: string | null;
  projectId: string | null;
  projectName: string | null;
  clientId: string | null;
  clientName: string | null;
  assigneeName: string | null;
  assignedToMe: boolean;
};

const builtInTaskLabels: Record<string, string> = {
  work: "General task",
  call: "Call",
  email: "Email",
  meeting: "Meeting",
  follow_up: "Follow-up",
};
function taskTypeLabel(kind: string) {
  return Object.hasOwn(builtInTaskLabels, kind) ? builtInTaskLabels[kind] : kind;
}

export function MyWorkWorkspace() {
  const params = useSearchParams();
  const focus = params.get("task");
  const clientPreset = params.get("client") ?? "";
  const kindPreset = params.get("kind");
  const [kind, setKind] = useState(kindPreset === "call" ? "Call" : "");
  const [filter, setFilter] = useState("open");
  const [busy, setBusy] = useState(false);
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const canAssign = usePermission("projects", "create");
  const canViewClients = usePermission("clients", "view");

  const tasksQuery = useQuery({
    queryKey: ["my-work", focus],
    queryFn: async ({ signal }): Promise<Assignment[]> =>
      (await api(`/tasks?scope=mine${focus ? `&focus=${encodeURIComponent(focus)}` : ""}`, { signal })).data,
    refetchInterval: 15_000,
  });
  const projectsQuery = useQuery({
    queryKey: ["assignment-projects"],
    queryFn: async ({ signal }): Promise<AssignmentOption[]> => (await api("/projects", { signal })).data,
  });
  const assigneesQuery = useQuery({
    queryKey: ["task-assignees"],
    queryFn: async ({ signal }): Promise<AssignmentOption[]> => (await api("/task-assignees", { signal })).data,
    enabled: canAssign,
  });
  const typesQuery = useQuery({
    queryKey: ["frequent-task-types"],
    queryFn: async ({ signal }): Promise<{ name: string; uses: number }[]> =>
      (await api("/task-types", { signal })).data,
  });
  const clientsQuery = useQuery({
    queryKey: ["task-clients"],
    queryFn: async ({ signal }): Promise<AssignmentOption[]> => (await api("/task-clients", { signal })).data,
    enabled: canAssign && canViewClients,
  });
  const tasks = tasksQuery.data ?? [];
  const visible = tasks.filter((task) => {
    if (task.id === focus || filter === "all") return true;
    if (filter === "sent") return !!task.assigneeName && !task.assignedToMe;
    return filter === "done" ? task.status === "done" : task.status !== "done" && (!task.assigneeName || task.assignedToMe);
  });

  async function addTask(form: HTMLFormElement) {
    const values = new FormData(form);
    const assigneeId = values.get("assigneeId") || null;
    const clientId = values.get("clientId") || null;
    const label = kind.trim();
    const taskKind = Object.entries(builtInTaskLabels)
      .find(([, name]) => name.toLowerCase() === label.toLowerCase())?.[0] ?? (label || "work");
    setBusy(true);
    setError("");
    setConfirmation("");
    try {
      await api(canAssign && (assigneeId || clientId) ? "/tasks" : "/me/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: values.get("title"),
          description: values.get("description") || null,
          kind: taskKind,
          assigneeId,
          assignToSelf: !assigneeId,
          clientId,
          projectId: values.get("projectId") || null,
          dueDate: values.get("dueDate") || null,
          priority: values.get("priority"),
        }),
      });
      form.reset();
      setKind("");
      void typesQuery.refetch();
      if (assigneeId) setFilter("sent");
      else setFilter("open");
      const assignee = assigneesQuery.data?.find((person) => person.id === assigneeId);
      setConfirmation(assignee ? `Assigned to ${assignee.name}.` : "Work added.");
      await tasksQuery.refetch();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(id: string, status: string) {
    setUpdating(id);
    setError("");
    try {
      await api(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      await tasksQuery.refetch();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setUpdating(null);
    }
  }

  return <div>
    <Heading title="My work" description="Manage the work assigned to you and follow up on work you’ve delegated." />
    {error && <div className="mb-4"><ErrorLine message={error} /></div>}
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
      <section className={card}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Todos and assignments</h2>
          <select aria-label="Show work" value={filter} onChange={(event) => setFilter(event.target.value)} className={`${field} h-8 w-40`}>
            <option value="open">My open work</option><option value="sent">Delegated by me</option>
            <option value="done">Completed</option><option value="all">All work</option>
          </select>
        </div>
        {focus && !tasksQuery.isPending && !tasks.some((task) => task.id === focus) && <p className="mb-3 text-xs" role="status">This assignment is unavailable.</p>}
        {tasksQuery.isPending ? <p role="status" className="text-sm" style={muted}>Loading assignments…</p>
          : tasksQuery.isError ? <button type="button" className={secondaryButton} onClick={() => void tasksQuery.refetch()}>Retry loading assignments</button>
          : visible.length ? <div className="space-y-2">{visible.map((task) =>
            <article key={task.id} id={`task-${task.id}`} className={`rounded-lg border p-3 ${task.id === focus ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)]"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-semibold">{task.title}</h3>
                  <p className="mt-1 text-xs" style={muted}>
                    {taskTypeLabel(task.kind)} · {dateLabel(task.dueDate)} · {statusLabel(task.priority)}
                    {task.assigneeName && !task.assignedToMe ? ` · Assigned to ${task.assigneeName}` : ""}
                  </p>
                </div>
                <select aria-label={`Status for ${task.title}`} value={task.status} disabled={updating !== null}
                  onChange={(event) => void setStatus(task.id, event.target.value)}
                  className="h-8 rounded-lg border bg-[var(--panel)] px-2 text-xs">
                  <option value="todo">To do</option><option value="in_progress">In progress</option>
                  <option value="blocked">Blocked</option><option value="done">Done</option>
                </select>
              </div>
              {task.description && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{task.description}</p>}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--accent)]">
                {task.projectId && task.projectName && <Link className="underline" href={`/projects/${task.projectId}`}>{task.projectName}</Link>}
                {task.clientId && task.clientName && (canViewClients
                  ? <Link className="underline" href={`/clients/${task.clientId}`}>{task.clientName}</Link>
                  : <span>{task.clientName}</span>)}
              </div>
            </article>)}</div>
          : <Empty title="No assignments in this view" detail="New assignments will appear here as soon as they’re available." />}
      </section>
      <section className={card}>
        <h2 className="text-sm font-semibold">{canAssign ? "Assign work" : "Add a todo"}</h2>
        <form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); void addTask(event.currentTarget); }}>
          {canAssign && <label className="block text-xs font-medium">Assign to
            <select name="assigneeId" disabled={assigneesQuery.isPending || assigneesQuery.isError} className={`${field} mt-1.5`}>
              <option value="">Myself</option>
              {assigneesQuery.data?.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>}
          {canAssign && assigneesQuery.isError && <button type="button" className={secondaryButton} onClick={() => void assigneesQuery.refetch()}>Retry loading teammates</button>}
          <div>
            <label className="block text-xs font-medium">Work type
              <input value={kind} onChange={(event) => setKind(event.target.value)}
                maxLength={60} placeholder="e.g. Site visit, document review, or call" className={`${field} mt-1.5`} />
            </label>
            {!!typesQuery.data?.length && <div className="mt-2">
              <p className="mb-1.5 text-xs" style={muted}>Frequently used</p>
              <div className="flex flex-wrap gap-1.5">
                {typesQuery.data.map(({ name }) => {
                  const label = taskTypeLabel(name);
                  const selected = kind.trim().toLowerCase() === label.toLowerCase();
                  return <button key={name} type="button" aria-pressed={selected} onClick={() => setKind(label)}
                    className="rounded-full border border-[var(--line)] px-2.5 py-1 text-xs aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-soft)]">
                    {label}
                  </button>;
                })}
              </div>
            </div>}
          </div>
          {canAssign && canViewClients && <>
            <label className="block text-xs font-medium">Client (optional)
              <select key={`${clientPreset}:${clientsQuery.isSuccess}`} name="clientId" defaultValue={clientPreset}
                disabled={clientsQuery.isPending || clientsQuery.isError} className={`${field} mt-1.5`}>
                <option value="">Select a client</option>
                {clientsQuery.data?.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
              </select>
            </label>
            {clientsQuery.isError && <button type="button" className={secondaryButton} onClick={() => void clientsQuery.refetch()}>Retry loading clients</button>}
          </>}
          <label className="block text-xs font-medium">What needs to get done?
            <input required minLength={2} name="title" maxLength={200} placeholder={kind.trim().toLowerCase() === "call" ? "e.g. Confirm the quote with the client" : "e.g. Send the project brief"} className={`${field} mt-1.5`} />
          </label>
          <label className="block text-xs font-medium">Project (optional)
            <select name="projectId" className={`${field} mt-1.5`}>
              <option value="">Select a project</option>
              {projectsQuery.data?.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium">Due date<input name="dueDate" type="date" className={`${field} mt-1.5`} /></label>
            <label className="block text-xs font-medium">Priority
              <select name="priority" className={`${field} mt-1.5`}>
                <option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option><option value="low">Low</option>
              </select>
            </label>
          </div>
          <label className="block text-xs font-medium">Instructions
            <textarea name="description" rows={3} maxLength={3000} className={`${field} mt-1.5 h-auto py-2`} placeholder="Add the context or outcome you need." />
          </label>
          <button disabled={busy} className={button}><Plus size={15} /> {busy ? "Saving…" : canAssign ? "Create assignment" : "Add todo"}</button>
          {confirmation && <p role="status" className="text-xs" style={muted}>{confirmation}</p>}
        </form>
      </section>
    </div>
  </div>;
}

export function ProjectsWorkspace() {
  const [projects, setProjects] = useState<Row[]>([]); const [clients, setClients] = useState<Row[]>([]); const [showCreate, setShowCreate] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const refresh = useCallback(async () => { const [p, c] = await Promise.all([api("/projects"), api("/clients?pageSize=100")]); setProjects(p.data); setClients(c.data); }, []);
  useEffect(() => { void refresh().catch((e: Error) => setError(e.message)); }, [refresh]);
  async function create(form: HTMLFormElement) { const f = new FormData(form); setBusy(true); setError(""); try { await api("/projects", { method: "POST", body: JSON.stringify({ name: f.get("name"), description: f.get("description") || undefined, clientId: f.get("clientId") || null, priority: f.get("priority"), startDate: f.get("startDate") || null, endDate: f.get("endDate") || null }) }); form.reset(); setShowCreate(false); await refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  return <div><Heading title="Projects" description="Shared plans, client context and progress across the company." actions={<button onClick={() => setShowCreate((v) => !v)} className={button}><Plus size={15}/> New project</button>}/>{error && <div className="mb-4"><ErrorLine message={error}/></div>}
    {showCreate && <form onSubmit={(e) => { e.preventDefault(); void create(e.currentTarget); }} className={`${card} mb-5`}><div className="mb-4"><h2 className="text-sm font-semibold">Create a project</h2><p className="mt-1 text-xs" style={muted}>Set a clear owner, client and timeline. You can add the team and tasks after creation.</p></div><div className="grid gap-3 md:grid-cols-2"><label className="text-xs font-medium">Project name<input required name="name" placeholder="e.g. Client onboarding refresh" className={`${field} mt-1.5`}/></label><label className="text-xs font-medium">Client<select name="clientId" className={`${field} mt-1.5`}><option value="">Internal project</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="text-xs font-medium">Start<input name="startDate" type="date" className={`${field} mt-1.5`}/></label><label className="text-xs font-medium">Target date<input name="endDate" type="date" className={`${field} mt-1.5`}/></label><label className="text-xs font-medium">Priority<select name="priority" className={`${field} mt-1.5`}><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option><option value="low">Low</option></select></label><label className="text-xs font-medium md:col-span-2">Purpose<textarea name="description" rows={3} placeholder="What will be delivered and how will the team know it is done?" className={`${field} mt-1.5 h-auto py-2`}/></label></div><div className="mt-4 flex gap-2"><button disabled={busy} className={button}>Create project</button><button type="button" onClick={() => setShowCreate(false)} className={secondaryButton}>Cancel</button></div></form>}
    {projects.length ? <div className="grid gap-3 lg:grid-cols-2">{projects.map((project) => { const percent = project.taskCount ? Math.round((project.completedCount / project.taskCount) * 100) : 0; return <Link href={`/projects/${project.id}`} key={project.id} className={`${card} min-w-0 transition hover:-translate-y-0.5 hover:bg-black/[.02] dark:hover:bg-white/[.02]`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-base font-semibold tracking-tight">{project.name}</p><p className="mt-1 truncate text-xs" style={muted}>{project.clientName ?? "Internal project"} · Project contact {project.ownerName ?? "Unassigned"}</p></div><Status value={project.status}/></div><p className="mt-4 line-clamp-2 min-h-9 text-xs leading-5" style={muted}>{project.description || "Add a short project brief to give the team shared context."}</p><div className="mt-4"><div className="mb-2 flex items-center justify-between text-xs"><span style={muted}>{project.completedCount}/{project.taskCount} tasks complete</span><span className="font-medium">{percent}%</span></div><div className="h-1.5 overflow-hidden rounded-full" style={{ background: "var(--bg)" }}><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${percent}%` }}/></div></div><div className="mt-4 flex items-center justify-between border-t pt-3 text-xs" style={{ borderColor: "var(--line)" }}><span className="flex items-center gap-1.5" style={muted}><Status value={project.health}/></span><span style={muted}>{project.endDate ? `Target ${dateLabel(project.endDate)}` : "No target date"}<ArrowRight className="ml-1 inline" size={13}/></span></div></Link>; })}</div> : <Empty title="No projects yet" detail="Create a project to give the team one place for ownership, assignments and updates." action={<button onClick={() => setShowCreate(true)} className={button}><Plus size={15}/> New project</button>}/>}
  </div>;
}

export function ProjectDetailWorkspace({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<Row | null>(null); const [people, setPeople] = useState<Row[]>([]); const [error, setError] = useState(""); const [showTask, setShowTask] = useState(false); const [busy, setBusy] = useState(false); const [showEditProject, setShowEditProject] = useState(false); const [editBusy, setEditBusy] = useState(false); const [showLink, setShowLink] = useState(false); const [linkBusy, setLinkBusy] = useState(false);
  const canEditProject = usePermission("projects", "edit");
  const refresh = useCallback(async () => { const [p, d] = await Promise.all([api(`/projects/${projectId}`), api("/directory")]); setProject(p.data); setPeople(d.data); }, [projectId]);
  useEffect(() => { void refresh().catch((e: Error) => setError(e.message)); }, [refresh]);
  async function addTask(form: HTMLFormElement) { const f = new FormData(form); setBusy(true); setError(""); try { await api("/tasks", { method: "POST", body: JSON.stringify({ projectId, title: f.get("title"), description: f.get("description") || undefined, assigneeId: f.get("assigneeId") || null, priority: f.get("priority"), dueDate: f.get("dueDate") || null }) }); form.reset(); setShowTask(false); await refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  async function changeTask(id: string, status: string) { try { await api(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function logUpdate(form: HTMLFormElement) { const f = new FormData(form); try { await api("/activity", { method: "POST", body: JSON.stringify({ projectId, summary: f.get("summary"), body: f.get("body") || undefined, kind: f.get("kind") }) }); form.reset(); await refresh(); } catch (e) { setError((e as Error).message); } }
  async function updateProject(form: HTMLFormElement) {
    const values = new FormData(form);
    setEditBusy(true); setError("");
    try {
      await api("/projects/" + projectId, { method: "PATCH", body: JSON.stringify({
        name: values.get("name"), description: values.get("description") || null,
        status: values.get("status"), priority: values.get("priority"), health: values.get("health"),
        startDate: values.get("startDate") || null, endDate: values.get("endDate") || null,
      }) });
      setShowEditProject(false); await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save project details.");
    } finally {
      setEditBusy(false);
    }
  }
  async function addProjectLink(form: HTMLFormElement) {
    const values = new FormData(form);
    setLinkBusy(true); setError("");
    try {
      await api("/projects/" + projectId + "/links", { method: "POST", body: JSON.stringify({
        title: values.get("title"), url: values.get("url"), description: values.get("description") || null,
      }) });
      form.reset(); setShowLink(false); await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add the project link.");
    } finally {
      setLinkBusy(false);
    }
  }
  async function removeProjectLink(linkId: string, title: string) {
    if (!window.confirm("Remove “" + title + "” from this project?")) return;
    setLinkBusy(true); setError("");
    try {
      await api("/projects/" + projectId + "/links/" + linkId, { method: "DELETE" });
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove the project link.");
    } finally {
      setLinkBusy(false);
    }
  }
  if (!project) return <div>{error ? <ErrorLine message={error}/> : <p className="py-16 text-center text-sm" style={muted}>Loading project…</p>}</div>;
  const done = project.tasks.filter((t: Row) => t.status === "done").length; const percent = project.tasks.length ? Math.round(done / project.tasks.length * 100) : 0;
  return <div><div className="mb-4"><Link href="/projects" className="text-xs" style={{ color: "var(--muted)" }}>Projects <ArrowRight size={12} className="mx-1 inline"/> {project.name}</Link></div><Heading title={project.name} description={`${project.clientName ?? "Internal project"} · Project contact ${project.ownerName ?? "Unassigned"}`} actions={<div className="flex flex-wrap gap-2">{canEditProject && <button className={secondaryButton} onClick={() => setShowEditProject((value) => !value)}><Pencil size={14}/> Edit details</button>}<button className={button} onClick={() => setShowTask((v) => !v)}><Plus size={15}/> Assign work</button></div>}/>{error && <div className="mb-4"><ErrorLine message={error}/></div>}
    <div className="mb-4 grid gap-3 sm:grid-cols-4"><div className={card}><p className="text-xs" style={muted}>Progress</p><p className="mt-1 text-2xl font-semibold">{percent}%</p><p className="mt-1 text-xs" style={muted}>{done} of {project.tasks.length} tasks complete</p></div><div className={card}><p className="text-xs" style={muted}>Status</p><div className="mt-2"><Status value={project.status}/></div></div><div className={card}><p className="text-xs" style={muted}>Health</p><div className="mt-2"><Status value={project.health}/></div></div><div className={card}><p className="text-xs" style={muted}>Target date</p><p className="mt-2 text-sm font-medium">{dateLabel(project.endDate)}</p></div></div>
    {canEditProject && showEditProject && <form onSubmit={(event) => { event.preventDefault(); void updateProject(event.currentTarget); }} className={card + " mb-4"}>
      <h2 className="mb-3 text-sm font-semibold">Edit project details</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium sm:col-span-2">Project name<input name="name" required minLength={2} maxLength={200} defaultValue={project.name} className={field + " mt-1.5"}/></label>
        <label className="text-xs font-medium">Status<select name="status" defaultValue={project.status} className={field + " mt-1.5"}><option value="planned">Planned</option><option value="active">Active</option><option value="paused">Paused</option><option value="complete">Complete</option></select></label>
        <label className="text-xs font-medium">Priority<select name="priority" defaultValue={project.priority} className={field + " mt-1.5"}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
        <label className="text-xs font-medium">Health<select name="health" defaultValue={project.health} className={field + " mt-1.5"}><option value="on_track">On track</option><option value="at_risk">At risk</option><option value="off_track">Off track</option></select></label>
        <label className="text-xs font-medium">Start date<input name="startDate" type="date" defaultValue={project.startDate ?? ""} className={field + " mt-1.5"}/></label>
        <label className="text-xs font-medium">Target date<input name="endDate" type="date" defaultValue={project.endDate ?? ""} className={field + " mt-1.5"}/></label>
        <label className="text-xs font-medium sm:col-span-2">Project brief<textarea name="description" rows={3} maxLength={5000} defaultValue={project.description ?? ""} className={field + " mt-1.5 h-auto py-2"}/></label>
      </div>
      <div className="mt-3 flex gap-2"><button disabled={editBusy} className={button}>{editBusy ? "Saving…" : "Save details"}</button><button type="button" className={secondaryButton} onClick={() => setShowEditProject(false)}>Cancel</button></div>
    </form>}
    {project.description && <section className={`${card} mb-4`}><h2 className="text-sm font-semibold">Project brief</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6" style={muted}>{project.description}</p></section>}
    {canEditProject && showLink && <form onSubmit={(event) => { event.preventDefault(); void addProjectLink(event.currentTarget); }} className={card + " mb-4"}>
      <h2 className="mb-3 text-sm font-semibold">Add a project link</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium">Name<input name="title" required minLength={2} maxLength={120} className={field + " mt-1.5"} placeholder="Design file, brief, or shared folder"/></label>
        <label className="text-xs font-medium">Web address<input name="url" type="url" required maxLength={2048} className={field + " mt-1.5"} placeholder="https://…"/></label>
        <label className="text-xs font-medium sm:col-span-2">What is it for?<input name="description" maxLength={500} className={field + " mt-1.5"} placeholder="Optional context for teammates"/></label>
      </div>
      <div className="mt-3 flex gap-2"><button disabled={linkBusy} className={button}>{linkBusy ? "Saving…" : "Save link"}</button><button type="button" className={secondaryButton} onClick={() => setShowLink(false)}>Cancel</button></div>
    </form>}
    <section className={card + " mb-4"} aria-label="Project links">
      <div className="mb-3 flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">Project links</h2><p className="mt-1 text-xs" style={muted}>Reference documents, designs, and shared resources</p></div>{canEditProject && <button className={secondaryButton} onClick={() => setShowLink(true)}><Link2 size={14}/> Add link</button>}</div>
      {project.links?.length ? <div className="space-y-2">{project.links.map((item: Row) => <div key={item.id} className="flex items-start gap-3 rounded-xl p-3" style={{ background: "var(--bg)" }}>
        <span className="mt-0.5 rounded-lg p-2" style={{ color: "var(--accent)", background: "var(--accent-soft)" }}><ExternalLink size={15}/></span>
        <div className="min-w-0 flex-1"><a href={item.url} target="_blank" rel="noreferrer" className="break-words text-sm font-medium hover:underline" style={{ color: "var(--accent)" }}>{item.title}</a>{item.description && <p className="mt-1 text-xs leading-5" style={muted}>{item.description}</p>}<p className="mt-1 truncate text-[10px]" style={muted}>{item.createdByName ? "Added by " + item.createdByName : "Shared project link"}</p></div>
        {canEditProject && <button type="button" disabled={linkBusy} aria-label={"Remove link " + item.title} title="Remove link" className="rounded-lg p-2 hover:bg-black/[.04] dark:hover:bg-white/[.05]" onClick={() => void removeProjectLink(item.id, item.title)}><Trash2 size={15}/></button>}
      </div>)}</div> : <Empty title="No project links yet" detail="Keep the brief, designs, and shared resources one click away." action={canEditProject ? <button className={secondaryButton} onClick={() => setShowLink(true)}><Link2 size={14}/> Add the first link</button> : undefined}/>}
    </section>
    {project.clientId && <section className={`${card} mb-4`}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-semibold">Client record</h2><p className="mt-1 text-xs" style={muted}>Shared context connected to this project</p></div><Link href={`/clients/${project.clientId}`} className="text-xs font-medium" style={{ color: "var(--accent)" }}>Open client record <ArrowRight size={13} className="ml-1 inline"/></Link></div><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div><p className="text-[10px] uppercase tracking-wide" style={muted}>Client</p><p className="mt-1 text-sm font-medium">{project.clientName}</p></div><div><p className="text-[10px] uppercase tracking-wide" style={muted}>Industry / status</p><p className="mt-1 text-sm">{project.clientIndustry ?? "—"} · {statusLabel(project.clientStatus)}</p></div><div><p className="text-[10px] uppercase tracking-wide" style={muted}>Email</p><p className="mt-1 break-all text-sm">{project.clientEmail || "No email on file"}</p></div><div><p className="text-[10px] uppercase tracking-wide" style={muted}>Phone</p><p className="mt-1 text-sm">{project.clientPhone || "No phone on file"}</p></div></div></section>}
    {showTask && <form onSubmit={(e) => { e.preventDefault(); void addTask(e.currentTarget); }} className={`${card} mb-4`}><h2 className="mb-4 text-sm font-semibold">Assign a task</h2><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium">Task<input required name="title" className={`${field} mt-1.5`} placeholder="What needs to happen?"/></label><label className="text-xs font-medium">Assign to<select name="assigneeId" className={`${field} mt-1.5`}><option value="">Unassigned</option>{people.filter((p) => p.employeeId).map((p) => <option key={p.id} value={p.employeeId}>{p.name}{p.department ? ` · ${p.department}` : ""}</option>)}</select></label><label className="text-xs font-medium">Due date<input name="dueDate" type="date" className={`${field} mt-1.5`}/></label><label className="text-xs font-medium">Priority<select name="priority" className={`${field} mt-1.5`}><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option><option value="low">Low</option></select></label><label className="text-xs font-medium sm:col-span-2">Context<textarea name="description" rows={2} className={`${field} mt-1.5 h-auto py-2`}/></label></div><div className="mt-3 flex gap-2"><button disabled={busy} className={button}>Assign task</button><button type="button" className={secondaryButton} onClick={() => setShowTask(false)}>Cancel</button></div></form>}
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,.8fr)]"><section className={card}><div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-semibold">Team assignments</h2><p className="mt-1 text-xs" style={muted}>Owners, next actions and delivery state</p></div><span className="text-xs" style={muted}>{project.tasks.length} tasks</span></div>{project.tasks.length ? <div className="divide-y" style={{ borderColor: "var(--line)" }}>{project.tasks.map((task: Row) => <div key={task.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0"><span className="min-w-0 flex-1"><span className="block text-sm font-medium">{task.title}</span><span className="mt-1 block text-xs" style={muted}>{task.assigneeName ?? "Unassigned"} · Due {dateLabel(task.dueDate)}</span></span><Status value={task.priority}/><select aria-label={`Status for ${task.title}`} value={task.status} onChange={(e) => void changeTask(task.id, e.target.value)} className="h-8 rounded-lg border bg-transparent px-2 text-xs"><option value="todo">To do</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="done">Done</option></select></div>)}</div> : <Empty title="No assignments yet" detail="Add the first action and assign a clear owner." action={<button className={button} onClick={() => setShowTask(true)}><Plus size={14}/> Assign work</button>}/>}</section>
      <section className={card}><h2 className="text-sm font-semibold">Project updates</h2><p className="mt-1 text-xs" style={muted}>Progress, decisions and blockers</p><form className="my-4 space-y-2 rounded-lg border p-3" style={{ borderColor: "var(--line)" }} onSubmit={(e) => { e.preventDefault(); void logUpdate(e.currentTarget); }}><input name="summary" required placeholder="Share a concise update" className={field}/><textarea name="body" rows={2} placeholder="Add context or next step" className={`${field} h-auto py-2`}/><div className="flex justify-between"><select name="kind" className="h-8 rounded-lg border bg-transparent px-2 text-xs"><option value="update">Progress</option><option value="blocker">Blocker</option><option value="decision">Decision</option><option value="note">Note</option></select><button className={button}><Send size={13}/> Post update</button></div></form>{project.updates.length ? <div className="space-y-4">{project.updates.map((item: Row) => <div key={item.id} className="border-l-2 pl-3" style={{ borderColor: "var(--line)" }}><div className="flex justify-between gap-2"><p className="text-xs font-medium">{item.summary}</p><span className="text-[10px]" style={muted}>{timeLabel(item.createdAt)}</span></div><p className="mt-1 text-[11px]" style={muted}>{item.authorName} · {statusLabel(item.kind)}</p>{item.body && <p className="mt-1 text-xs leading-5" style={muted}>{item.body}</p>}</div>)}</div> : <p className="py-4 text-center text-xs" style={muted}>No updates have been posted yet.</p>}</section></div>
    <ProjectDiscussion projectId={projectId}/>
  </div>;
}

function ProjectDiscussion({ projectId }: { projectId: string }) {
  const [items, setItems] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const result = await api(`/messages?channel=project&projectId=${projectId}`);
    setItems(result.data);
  }, [projectId]);
  useEffect(() => { void refresh().catch((e: Error) => setError(e.message)); }, [refresh]);
  async function send(form: HTMLFormElement) {
    const body = String(new FormData(form).get("body") ?? "").trim();
    if (!body) return;
    setBusy(true);
    setError("");
    try {
      await api("/messages", { method: "POST", body: JSON.stringify({ channel: "project", projectId, body }) });
      form.reset();
      await refresh();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section className={`${card} mt-4`}><div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">Project discussion</h2><p className="mt-1 text-xs" style={muted}>A shared thread for questions, handoffs and decisions about this work.</p></div><MessageSquareText size={17} style={{ color: "var(--accent)" }}/></div>{error && <div className="mb-3"><ErrorLine message={error}/></div>}<div className="mb-4 max-h-80 space-y-4 overflow-y-auto">{items.length ? items.map((item) => <div key={item.id} className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{item.authorName?.split(" ").map((part: string) => part[0]).slice(0, 2).join("")}</span><div className="min-w-0 flex-1 border-b pb-3 last:border-0" style={{ borderColor: "var(--line)" }}><div className="flex flex-wrap items-baseline justify-between gap-2"><p className="text-xs font-semibold">{item.authorName}</p><time className="text-[10px]" style={muted}>{timeLabel(item.createdAt)}</time></div><p className="mt-1 whitespace-pre-wrap text-sm leading-6">{item.body}</p></div></div>) : <Empty title="Start the project discussion" detail="Add context here so the whole team can find the conversation beside the brief, assignments and updates."/>}</div><form className="flex items-end gap-2 border-t pt-3" style={{ borderColor: "var(--line)" }} onSubmit={(e) => { e.preventDefault(); void send(e.currentTarget); }}><textarea name="body" required rows={2} maxLength={5000} placeholder="Ask a question, share context or hand off the next step…" className={`${field} h-auto min-h-11 flex-1 resize-y py-2`}/><button disabled={busy} className={button}><Send size={14}/>{busy ? "Sending" : "Send"}</button></form></section>;
}

export function ActivityWorkspace() {
  const [items, setItems] = useState<Row[]>([]);
  const [people, setPeople] = useState<Row[]>([]);
  const [person, setPerson] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const params = new URLSearchParams();
    if (person) params.set("userId", person);
    if (date) params.set("date", date);
    const [activity, directory] = await Promise.all([api(`/activity${params.size ? `?${params}` : ""}`), api("/directory")]);
    setItems(activity.data);
    setPeople(directory.data);
  }, [person, date]);
  useEffect(() => { void refresh().catch((e: Error) => setError(e.message)); }, [refresh]);
  async function submit(form: HTMLFormElement) {
    const values = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await api("/activity", { method: "POST", body: JSON.stringify({ summary: values.get("summary"), body: values.get("body") || undefined, kind: values.get("kind") }) });
      form.reset();
      await refresh();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const groups = useMemo(() => {
    const byDay = new Map<string, Row[]>();
    for (const item of items) {
      const key = new Date(item.createdAt).toDateString();
      byDay.set(key, [...(byDay.get(key) ?? []), item]);
    }
    return [...byDay.entries()];
  }, [items]);
  return <div><Heading title="Team activity" description="See what everyone moved forward, day by day. Task changes and progress notes share one timeline." actions={<div className="flex flex-wrap gap-2"><select aria-label="Filter activity by teammate" value={person} onChange={(e) => setPerson(e.target.value)} className={`${field} w-44`}><option value="">Everyone</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><input aria-label="Filter activity by day" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${field} w-40`}/></div>}/>{error && <div className="mb-4"><ErrorLine message={error}/></div>}
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]"><section className={`${card} space-y-6`}>{groups.length ? groups.map(([day, events]) => <div key={day}><h2 className="mb-4 border-b pb-2 text-xs font-semibold" style={{ borderColor: "var(--line)" }}>{new Date(events[0]!.createdAt).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</h2><div className="space-y-5">{events.map((item) => <div key={item.id} className="flex gap-3"><span className="mt-0.5 rounded-full p-2" style={{ color: "var(--accent)", background: "var(--accent-soft)" }}><Activity size={15}/></span><div className="min-w-0 flex-1 border-b pb-4" style={{ borderColor: "var(--line)" }}><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{item.authorName} <span className="font-normal">{item.kind === "blocker" ? "flagged a blocker" : item.kind === "decision" ? "recorded a decision" : item.kind === "note" ? "left a note" : "shared progress"}</span></p><time className="text-xs" style={muted}>{timeLabel(item.createdAt)}</time></div><p className="mt-2 text-sm">{item.summary}</p>{item.body && <p className="mt-1 text-xs leading-5" style={muted}>{item.body}</p>}{item.projectName && <Link href={item.projectId ? `/projects/${item.projectId}` : "/projects"} className="mt-2 inline-block text-xs font-medium" style={{ color: "var(--accent)" }}>{item.projectName}</Link>}</div></div>)}</div></div>) : <Empty title="No activity for this view" detail="Progress notes and task changes will appear here as the team updates their work."/>}</section>
      <section className={card}><h2 className="text-sm font-semibold">Share an update</h2><p className="mt-1 text-xs" style={muted}>Keep it short, specific and useful to the next person.</p><form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}><label className="block text-xs font-medium">Type<select name="kind" className={`${field} mt-1.5`}><option value="update">Progress</option><option value="blocker">Blocker</option><option value="decision">Decision</option><option value="note">Note for the team</option></select></label><label className="block text-xs font-medium">Headline<input name="summary" required maxLength={200} className={`${field} mt-1.5`} placeholder="What changed?"/></label><label className="block text-xs font-medium">Details<textarea name="body" rows={5} className={`${field} mt-1.5 h-auto py-2`} placeholder="What did you finish? What is next? Is anything blocked?"/></label><button disabled={busy} className={button}><Send size={14}/> Share update</button></form>{error && <div className="mt-3"><ErrorLine message={error}/></div>}</section></div>
  </div>;
}

type WorkspaceTeam = {
  id: string;
  name: string;
  description: string | null;
  isMember: boolean;
  members: { userId: string; name: string; status: string }[];
};

export function TeamsWorkspace() {
  const queryClient = useQueryClient();
  const canCreate = usePermission("employees", "create");
  const canManage = usePermission("employees", "edit");
  const canViewDirectory = usePermission("employees", "view");
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const teams = useQuery({
    queryKey: ["teams"],
    queryFn: async ({ signal }): Promise<WorkspaceTeam[]> => (await api("/teams", { signal })).data,
  });
  const directory = useQuery({
    queryKey: ["team-directory"],
    queryFn: async ({ signal }): Promise<Row[]> => (await api("/directory", { signal })).data,
    enabled: canViewDirectory,
  });

  async function createTeam(form: HTMLFormElement) {
    const values = new FormData(form);
    setBusy("create"); setError("");
    try {
      await api("/teams", { method: "POST", body: JSON.stringify({
        name: values.get("name"), description: values.get("description") || null,
      }) });
      form.reset(); setShowCreate(false);
      await queryClient.invalidateQueries({ queryKey: ["teams"] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the team.");
    } finally { setBusy(""); }
  }

  async function updateTeam(teamId: string, form: HTMLFormElement) {
    const values = new FormData(form);
    setBusy("update:" + teamId); setError("");
    try {
      await api("/teams/" + teamId, { method: "PATCH", body: JSON.stringify({
        name: values.get("name"),
        description: values.get("description") || null,
      }) });
      setEditingId("");
      await queryClient.invalidateQueries({ queryKey: ["teams"] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the team.");
    } finally { setBusy(""); }
  }

  async function addMember(teamId: string, form: HTMLFormElement) {
    const userId = String(new FormData(form).get("userId") ?? "");
    if (!userId) return;
    setBusy(teamId + ":add"); setError("");
    try {
      await api("/teams/" + teamId + "/members", { method: "POST", body: JSON.stringify({ userId }) });
      form.reset();
      await queryClient.invalidateQueries({ queryKey: ["teams"] });
      await queryClient.invalidateQueries({ queryKey: ["message-channels"] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add the teammate.");
    } finally { setBusy(""); }
  }

  async function removeMember(teamId: string, userId: string) {
    setBusy(teamId + ":" + userId); setError("");
    try {
      await api("/teams/" + teamId + "/members/" + userId, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: ["teams"] });
      await queryClient.invalidateQueries({ queryKey: ["message-channels"] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove the teammate.");
    } finally { setBusy(""); }
  }

  return <div>
    <Heading title="Teams" description="Group people once, then use the same membership for team channels." actions={canCreate && <button className={button} aria-expanded={showCreate} onClick={() => setShowCreate((value) => !value)}><Plus size={15}/> New team</button>}/>
    {error && <div className="mb-4"><ErrorLine message={error}/></div>}
    {canManage && directory.isError && <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><ErrorLine message="Teammates could not load, so membership controls are unavailable."/><button className={secondaryButton} type="button" onClick={() => void directory.refetch()}>Retry teammates</button></div>}
    {canCreate && showCreate && <form className={card + " mb-4"} onSubmit={(event) => { event.preventDefault(); void createTeam(event.currentTarget); }}>
      <h2 className="mb-3 text-sm font-semibold">Create a team</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium">Team name<input name="name" required minLength={2} maxLength={80} className={field + " mt-1.5"} placeholder="Design, Operations, or Sales"/></label>
        <label className="text-xs font-medium">Purpose (optional)<input name="description" maxLength={500} className={field + " mt-1.5"} placeholder="What this team owns"/></label>
      </div>
      <p className="mt-3 text-xs" style={muted}>You’ll be added automatically. Add other teammates after creating the team.</p>
      <div className="mt-3 flex gap-2"><button className={button} disabled={!!busy}>{busy === "create" ? "Creating…" : "Create team"}</button><button className={secondaryButton} type="button" disabled={!!busy} onClick={() => setShowCreate(false)}>Cancel</button></div>
    </form>}
    {teams.isPending ? <p role="status" className="py-10 text-center text-sm" style={muted}>Loading teams…</p>
      : teams.isError ? <Empty title="Teams could not load" detail="Check your connection and try again." action={<button className={secondaryButton} onClick={() => void teams.refetch()}>Retry</button>}/>
      : teams.data?.length ? <div className="grid gap-3 lg:grid-cols-2">{teams.data.map((team) => {
        const memberIds = new Set(team.members.map((member) => member.userId));
        const available = (directory.data ?? []).filter((person) => person.id !== undefined && !memberIds.has(person.id));
        const editing = editingId === team.id;
        return <section key={team.id} className={card}>
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate text-base font-semibold">{team.name}</h2>{team.description && <p className="mt-1 text-xs" style={muted}>{team.description}</p>}</div><div className="flex shrink-0 items-center gap-2"><span className="rounded-full px-2.5 py-1 text-xs" style={{ color: "var(--accent)", background: "var(--accent-soft)" }}><Users size={13} className="mr-1 inline"/>{team.members.length}</span>{canManage && <button type="button" className={secondaryButton} aria-expanded={editing} onClick={() => { setError(""); setEditingId(editing ? "" : team.id); }}>Edit</button>}</div></div>
          {editing && canManage && <form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); void updateTeam(team.id, event.currentTarget); }}>
            <label className="block text-xs font-medium">Team name<input name="name" required minLength={2} maxLength={80} defaultValue={team.name} className={field + " mt-1.5"}/></label>
            <label className="block text-xs font-medium">Purpose<input name="description" maxLength={500} defaultValue={team.description ?? ""} className={field + " mt-1.5"}/></label>
            <div className="flex gap-2"><button className={button} disabled={!!busy}>{busy === "update:" + team.id ? "Saving…" : "Save changes"}</button><button className={secondaryButton} type="button" disabled={!!busy} onClick={() => setEditingId("")}>Cancel</button></div>
          </form>}
          <div className="mt-4 divide-y" style={{ borderColor: "var(--line)" }}>{team.members.map((member) => <div key={member.userId} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{member.name}</span><span className="mt-0.5 block truncate font-mono text-[10px]" style={muted}>{member.userId}</span></span>{member.status !== "active" && <Status value={member.status} />}{canManage && <button type="button" disabled={!!busy} aria-label={"Remove " + member.name + " from " + team.name} className="rounded-lg p-2 hover:bg-black/[.04] dark:hover:bg-white/[.05] disabled:opacity-50" onClick={() => void removeMember(team.id, member.userId)}><Trash2 size={14}/></button>}</div>)}</div>
          {canManage && available.length > 0 && <form className="mt-4 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void addMember(team.id, event.currentTarget); }}><label className="sr-only" htmlFor={"team-member-" + team.id}>Add a teammate to {team.name}</label><select id={"team-member-" + team.id} name="userId" required defaultValue="" disabled={!!busy} className={field + " min-w-0 flex-1"}><option value="" disabled>Add a teammate by name</option>{available.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.id}</option>)}</select><button className={secondaryButton} disabled={!!busy}>{busy === team.id + ":add" ? "Adding…" : "Add member"}</button></form>}
        </section>;
      })}</div> : <Empty title="No teams yet" detail="Create a team to group coworkers and give its members a shared channel." action={canCreate ? <button className={button} onClick={() => setShowCreate(true)}><Plus size={15}/> New team</button> : undefined}/>}
  </div>;
}

type MessageChannel = { id: string; name: string; description: string | null; teamId: string | null; teamName: string | null };
type MessageItem = { id: string; authorName: string | null; body: string; createdAt: string };

export function MessagesWorkspace() {
  const queryClient = useQueryClient();
  const canViewDirectory = usePermission("employees", "view");
  const [channel, setChannel] = useState("team");
  const [recipientId, setRecipientId] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [sending, setSending] = useState(false);
  const [createError, setCreateError] = useState("");
  const [sendError, setSendError] = useState("");
  const teams = useQuery({
    queryKey: ["teams"],
    queryFn: async ({ signal }): Promise<(Pick<WorkspaceTeam, "id" | "name" | "isMember">)[]> => (await api("/teams", { signal })).data,
    enabled: canViewDirectory,
  });
  const channels = useQuery({
    queryKey: ["message-channels"],
    queryFn: async ({ signal }): Promise<MessageChannel[]> => (await api("/message-channels", { signal })).data,
    refetchInterval: 30_000,
  });
  const directory = useQuery({
    queryKey: ["message-directory"],
    queryFn: async ({ signal }): Promise<AssignmentOption[]> => (await api("/directory", { signal })).data,
    enabled: canViewDirectory,
  });
  const custom = channels.data?.find((item) => item.id === channel);
  const selectedPerson = directory.data?.find((person) => person.id === recipientId);
  const direct = channel === "direct";
  const builtIn = channel === "team" || channel === "marketing";
  const canSend = direct ? !!selectedPerson : builtIn || !!custom;
  const conversationKey = ["messages", channel, direct ? recipientId : ""];
  const messages = useQuery({
    queryKey: conversationKey,
    queryFn: async ({ signal }): Promise<MessageItem[]> => {
      const query = new URLSearchParams(direct ? { recipientId } : builtIn ? { channel } : { channelId: channel });
      return (await api(`/messages?${query}`, { signal })).data;
    },
    enabled: canSend,
    refetchInterval: 10_000,
  });

  function selectChannel(id: string, personId = "") {
    setSendError("");
    setChannel(id);
    setRecipientId(personId);
  }

  async function createChannel(form: HTMLFormElement) {
    const values = new FormData(form);
    setCreating(true);
    setCreateError("");
    try {
      const { data: created } = await api("/message-channels", {
        method: "POST",
        body: JSON.stringify({ name: values.get("name"), description: values.get("description"), teamId: values.get("teamId") || null }),
      }) as { data: MessageChannel };
      await queryClient.cancelQueries({ queryKey: ["message-channels"] });
      queryClient.setQueryData<MessageChannel[]>(["message-channels"], (existing = []) =>
        [...existing.filter((item) => item.id !== created.id), created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      void queryClient.invalidateQueries({ queryKey: ["message-channels"] });
      selectChannel(created.id);
      setShowCreate(false);
    } catch (cause) {
      setCreateError((cause as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function send(form: HTMLFormElement) {
    const body = String(new FormData(form).get("body") ?? "").trim();
    if (!body || !canSend) return;
    setSending(true);
    setSendError("");
    try {
      await api("/messages", {
        method: "POST",
        body: JSON.stringify({
          channel: direct || builtIn ? channel : "custom",
          channelId: custom?.id,
          recipientId: direct ? recipientId : undefined,
          body,
        }),
      });
      form.reset();
      await queryClient.invalidateQueries({ queryKey: conversationKey });
    } catch (cause) {
      setSendError((cause as Error).message);
    } finally {
      setSending(false);
    }
  }

  const heading = direct ? selectedPerson?.name ?? "Choose a teammate"
    : `# ${custom?.name ?? (channel === "marketing" ? "Marketing" : "Team")}`;
  const channelButton = "flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-black/5 dark:hover:bg-white/5 aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-[var(--accent)]";
  return <div>
    <Heading title="Messages & notes" />
    <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className={`${card} min-w-0`}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Channels</h2>
          <button type="button" className={`${secondaryButton} h-8 gap-1 px-2 text-xs`} aria-expanded={showCreate}
            onClick={() => { setCreateError(""); setShowCreate(!showCreate); }}>
            <Plus size={14} /> New channel
          </button>
        </div>
        {showCreate && <form className="mb-3 space-y-2 rounded-lg border p-3"
          onSubmit={(event) => { event.preventDefault(); void createChannel(event.currentTarget); }}>
          <label className="block text-xs font-medium">Channel name
            <input name="name" required maxLength={60} placeholder="e.g. Site operations" className={`${field} mt-1`} />
          </label>
          <label className="block text-xs font-medium">Description (optional)
            <input name="description" maxLength={200} className={`${field} mt-1`} />
          </label>
          {canViewDirectory && teams.data?.some((team) => team.isMember) && <label className="block text-xs font-medium">Share with
            <select name="teamId" defaultValue="" className={field + " mt-1"}><option value="">Everyone in the workspace</option>{teams.data.filter((team) => team.isMember).map((team) => <option key={team.id} value={team.id}>Members of {team.name}</option>)}</select>
          </label>}
          <p className="text-xs" style={muted}>Workspace channels stay shared. Choosing a team limits messages to its members.</p>
          {createError && <ErrorLine message={createError} />}
          <button className={button} disabled={creating}>{creating ? "Creating…" : "Create channel"}</button>
        </form>}
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {[{ id: "team", name: "Team" }, { id: "marketing", name: "Marketing" }, ...(channels.data ?? [])].map((item) =>
            <button type="button" key={item.id} aria-pressed={channel === item.id} onClick={() => selectChannel(item.id)}
              className={channelButton}>
              <span aria-hidden="true" style={muted}>#</span><span className="min-w-0 flex-1 truncate" title={item.name}>{item.name}</span>{"teamName" in item && item.teamName && <span className="max-w-24 truncate rounded-full px-2 py-0.5 text-[10px]" style={{ color: "var(--accent)", background: "var(--accent-soft)" }}>{item.teamName}</span>}
            </button>)}
        </div>
        {channels.isError && <button type="button" className={`${secondaryButton} mt-2`} onClick={() => void channels.refetch()}>Retry channels</button>}
        {canViewDirectory && <>
          <h2 className="mb-2 mt-5 text-sm font-semibold">Direct notes</h2>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {directory.data?.map((person) => <button type="button" key={person.id}
              aria-pressed={direct && person.id === recipientId} onClick={() => selectChannel("direct", person.id)}
              className={channelButton}><span className="truncate">{person.name}</span></button>)}
          </div>
          {directory.isError && <button type="button" className={secondaryButton} onClick={() => void directory.refetch()}>Retry teammates</button>}
        </>}
      </aside>
      <section className={`${card} flex min-h-[520px] min-w-0 flex-col`}>
        <div className="mb-3 flex items-center justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--line)" }}>
          <div className="min-w-0">
            <h2 className="break-words text-sm font-semibold">{heading}</h2>
            <p className="mt-1 break-words text-xs" style={muted}>{direct ? "Private conversation" : custom?.teamName ? "Shared with " + custom.teamName : custom?.description || "Workspace channel"}</p>
          </div>
          <MessageSquareText size={17} className="shrink-0" style={muted} />
        </div>
        <div className="max-h-[55vh] min-h-64 flex-1 space-y-4 overflow-y-auto py-2">
          {messages.isError ? <button type="button" className={secondaryButton} onClick={() => void messages.refetch()}>Retry conversation</button>
            : messages.isPending ? <p role="status" className="text-sm" style={muted}>Loading messages…</p>
            : messages.data?.length ? messages.data.map((item) => <article key={item.id} className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <p className="text-xs font-semibold">{item.authorName ?? "Teammate"}</p>
                <time dateTime={item.createdAt} className="text-[10px]" style={muted}>{timeLabel(item.createdAt)}</time>
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{item.body}</p>
            </article>) : <Empty title="Start the conversation" detail="Send the first message here." />}
        </div>
        {sendError && <ErrorLine message={sendError} />}
        <form key={`${channel}:${recipientId}`} className="mt-3 flex items-end gap-2 border-t pt-3" style={{ borderColor: "var(--line)" }}
          onSubmit={(event) => { event.preventDefault(); void send(event.currentTarget); }}>
          <textarea name="body" rows={2} required maxLength={5000} aria-label="Message" placeholder="Write a message…"
            className={`${field} h-auto min-h-[44px] flex-1 resize-y py-2`} disabled={!canSend} />
          <button disabled={sending || !canSend} className={`${button} h-10`}><Send size={15} /> Send</button>
        </form>
      </section>
    </div>
  </div>;
}

function localDayKey(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function OutreachCalendar({ activities }: { activities: Row[] }) {
  const today = new Date();
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(() => localDayKey(today));
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const activity of activities) {
      const key = localDayKey(activity.contactedAt);
      if (key) result.set(key, (result.get(key) ?? 0) + 1);
    }
    return result;
  }, [activities]);
  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const mondayOffset = (first.getDay() + 6) % 7;
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - mondayOffset);
    return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
  }, [month]);
  const selected = activities.filter((activity) => localDayKey(activity.contactedAt) === selectedDay);
  function moveMonth(delta: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + delta, 1);
    setMonth(next);
    setSelectedDay(localDayKey(next));
  }
  const selectedLabel = new Date(selectedDay + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  return (
    <section className="surface mb-4 p-4 sm:p-5" aria-label="Outreach calendar">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2"><CalendarDays size={17} style={{ color: "var(--accent)" }}/><h2 className="text-sm font-semibold">Outreach calendar</h2></div>
            <div className="flex items-center gap-2">
              <button type="button" className="rounded-md p-1.5 hover:bg-black/[.04] dark:hover:bg-white/[.05]" aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft size={17}/></button>
              <span className="min-w-28 text-center text-xs font-medium">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
              <button type="button" className="rounded-md p-1.5 hover:bg-black/[.04] dark:hover:bg-white/[.05]" aria-label="Next month" onClick={() => moveMonth(1)}><ChevronRight size={17}/></button>
            </div>
          </div>
          <div className="grid grid-cols-7 text-center text-[10px]" style={{ color: "var(--muted)" }}>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day} className="py-1">{day}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1" role="group" aria-label={month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}>
            {days.map((day) => {
              const key = localDayKey(day);
              const count = counts.get(key) ?? 0;
              const inMonth = day.getMonth() === month.getMonth();
              const active = key === selectedDay;
              return <button key={key} type="button" aria-pressed={active}
                aria-label={day.toLocaleDateString("en-IN", { dateStyle: "full" }) + ": " + count + " outreach activities"}
                onClick={() => { setSelectedDay(key); if (!inMonth) setMonth(new Date(day.getFullYear(), day.getMonth(), 1)); }}
                className="flex min-h-10 flex-col items-center justify-center rounded-lg text-xs transition-colors"
                style={{ background: active ? "var(--accent-soft)" : "transparent", color: active ? "var(--accent)" : inMonth ? "var(--text)" : "var(--muted)" }}>
                <span>{day.getDate()}</span>
                <span className="mt-0.5 h-1.5 w-5 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>{count > 0 && <span className="block h-full rounded-full" style={{ width: Math.min(100, count * 25) + "%", background: "var(--accent)" }}/>}</span>
              </button>;
            })}
          </div>
        </div>
        <div className="rounded-xl p-3" style={{ background: "var(--bg)" }}>
          <div className="mb-3 flex items-center justify-between gap-2"><div><p className="text-xs font-semibold">{selectedLabel}</p><p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>{selected.length} {selected.length === 1 ? "touch" : "touches"}</p></div><Activity size={16} style={{ color: "var(--accent)" }}/></div>
          {selected.length ? <div className="space-y-2">
            {selected.slice(0, 4).map((activity) => <div key={activity.id} className="rounded-lg p-2" style={{ background: "var(--panel)" }}>
              <p className="truncate text-xs font-medium">{activity.clientId ? <Link href={"/clients/" + activity.clientId} className="hover:underline">{activity.clientName ?? "Prospect"}</Link> : activity.clientName ?? "General outreach"}</p>
              <p className="mt-1 text-[10px] capitalize" style={{ color: "var(--muted)" }}>{activity.type.replaceAll("_", " ")} · {statusLabel(activity.outcome)}</p>
              {(activity.clientEmail || activity.clientPhone) && <p className="mt-1 truncate text-[10px]" style={{ color: "var(--muted)" }}>{[activity.clientEmail, activity.clientPhone].filter(Boolean).join(" · ")}</p>}
              {activity.notes && <p className="mt-1 line-clamp-2 text-[10px] leading-4" style={{ color: "var(--muted)" }}>{activity.notes}</p>}
              {activity.followUpAt && <p className="mt-1 text-[10px] font-medium" style={{ color: "var(--accent)" }}>Follow up {dateLabel(activity.followUpAt)}</p>}
            </div>)}
            {selected.length > 4 && <p className="px-1 text-[10px]" style={{ color: "var(--muted)" }}>+{selected.length - 4} more in activity list</p>}
          </div> : <p className="py-4 text-center text-xs" style={{ color: "var(--muted)" }}>No outreach on this day.</p>}
        </div>
      </div>
    </section>
  );
}
export function MarketingWorkspace() {
  const canAssign = usePermission("projects", "create");
  const [data, setData] = useState<Row | null>(null); const [error, setError] = useState(""); const [showLead, setShowLead] = useState(false); const [showLog, setShowLog] = useState(false); const [busy, setBusy] = useState(false); const [scope, setScope] = useState("all");
  const refresh = useCallback(async () => { const m = await api("/marketing"); setData(m.data); }, []);
  useEffect(() => { void refresh().catch((e: Error) => setError(e.message)); }, [refresh]);
  async function submitLead(form: HTMLFormElement) { const f = new FormData(form); setBusy(true); setError(""); try { await api("/marketing/leads", { method: "POST", body: JSON.stringify({ name: f.get("name"), industry: f.get("industry") || undefined, email: f.get("email") || undefined, phone: f.get("phone") || undefined }) }); form.reset(); setShowLead(false); await refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  async function logCall(form: HTMLFormElement) { const f = new FormData(form); setBusy(true); setError(""); try { await api("/marketing/activities", { method: "POST", body: JSON.stringify({ clientId: f.get("clientId") || null, type: f.get("type"), outcome: f.get("outcome"), notes: f.get("notes") || undefined, followUpAt: f.get("followUpAt") || null }) }); form.reset(); setShowLog(false); await refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  const leads: Row[] = data?.leads ?? []; const clients: Row[] = data?.clients ?? []; const activities: Row[] = data?.activities ?? []; const team: Row[] = data?.team ?? [];
  const pending = activities.filter((x) => x.followUpAt && x.outcome !== "not_interested").sort((a,b) => String(a.followUpAt).localeCompare(String(b.followUpAt)));
  const shownActivities = scope === "follow_up" ? pending : activities;
  return <div><Heading title="Marketing & outreach" description="Leads, calls, outcomes and the follow-up that keeps opportunities moving." actions={<div className="flex flex-wrap gap-2">{canAssign && <Link className={secondaryButton} href="/my-work?kind=call">Assign a call</Link>}<button className={secondaryButton} onClick={() => setShowLog((v) => !v)}><Clock3 size={14}/> Log activity</button><button className={button} onClick={() => setShowLead((v) => !v)}><Plus size={14}/> New lead</button></div>}/>{error && <div className="mb-4"><ErrorLine message={error}/></div>}
    {showLead && <form onSubmit={(e) => { e.preventDefault(); void submitLead(e.currentTarget); }} className={`${card} mb-4`}><h2 className="mb-3 text-sm font-semibold">Add a prospect</h2><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium">Company<input required name="name" className={`${field} mt-1.5`}/></label><label className="text-xs font-medium">Industry<input name="industry" className={`${field} mt-1.5`}/></label><label className="text-xs font-medium">Email<input name="email" type="email" className={`${field} mt-1.5`}/></label><label className="text-xs font-medium">Phone<input name="phone" className={`${field} mt-1.5`}/></label></div><button disabled={busy} className={`${button} mt-3`}>Add lead</button></form>}
    {showLog && <form onSubmit={(e) => { e.preventDefault(); void logCall(e.currentTarget); }} className={`${card} mb-4`}><h2 className="mb-3 text-sm font-semibold">Log outreach</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><label className="text-xs font-medium">Client / lead<select name="clientId" className={`${field} mt-1.5`}><option value="">General outreach</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name} · {statusLabel(client.status)}</option>)}</select></label><label className="text-xs font-medium">Activity<select name="type" className={`${field} mt-1.5`}><option value="call">Call</option><option value="email">Email</option><option value="meeting">Meeting</option><option value="social">Social touch</option></select></label><label className="text-xs font-medium">Outcome<select name="outcome" className={`${field} mt-1.5`}><option value="connected">Connected</option><option value="no_answer">No answer</option><option value="voicemail">Voicemail</option><option value="qualified">Qualified</option><option value="follow_up">Follow up</option><option value="not_interested">Not interested</option></select></label><label className="text-xs font-medium">Follow-up date<input name="followUpAt" type="date" className={`${field} mt-1.5`}/></label><label className="text-xs font-medium sm:col-span-2">Notes<textarea name="notes" rows={2} className={`${field} mt-1.5 h-auto py-2`} placeholder="Who was reached, what was learned, and what happens next?"/></label></div><button disabled={busy} className={`${button} mt-3`}>Save activity</button></form>}
    <div className="mb-4 grid gap-3 sm:grid-cols-3"><div className={card}><p className="text-xs" style={muted}>New leads</p><p className="mt-1 text-2xl font-semibold">{leads.length}</p></div><div className={card}><p className="text-xs" style={muted}>Activities logged</p><p className="mt-1 text-2xl font-semibold">{activities.length}</p></div><div className={card}><p className="text-xs" style={muted}>Follow-ups pending</p><p className="mt-1 text-2xl font-semibold">{pending.length}</p></div></div>
    <OutreachCalendar activities={activities}/>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]"><section className={card}><div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-semibold">Outreach activity</h2><p className="mt-1 text-xs" style={muted}>Record calls, email touches and outcomes against a lead.</p></div><select value={scope} onChange={(e) => setScope(e.target.value)} className={`${field} h-8 w-36`}><option value="all">All activity</option><option value="follow_up">Follow-ups</option></select></div>{shownActivities.length ? <div className="space-y-4">{shownActivities.map((item) => <div key={item.id} className="flex gap-3 border-b pb-4 last:border-0 last:pb-0" style={{ borderColor: "var(--line)" }}><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Activity size={15}/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{item.clientName ?? "General outreach"} <span className="font-normal capitalize" style={muted}>· {item.type.replaceAll("_", " ")}</span></p><time className="text-xs" style={muted}>{timeLabel(item.contactedAt)}</time></div><p className="mt-1 text-xs" style={muted}>{item.actorName} · <Status value={item.outcome}/>{item.followUpAt && <span className="ml-2">Follow up {dateLabel(item.followUpAt)}</span>}</p>{item.notes && <p className="mt-2 text-sm leading-5">{item.notes}</p>}</div></div>)}</div> : <Empty title="No outreach logged" detail="Log the first call or prospect touch to start a useful shared record."/>}</section>
      <div className="space-y-4"><section className={card}><h2 className="text-sm font-semibold">Team call activity</h2><p className="mt-1 text-xs" style={muted}>Calls and unique prospects by teammate</p>{team.length ? <div className="mt-4 space-y-3">{team.map((person) => <div key={person.userId} className="flex items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold" style={{ background: "var(--bg)" }}>{person.name?.split(" ").map((x: string) => x[0]).slice(0,2).join("")}</span><span className="truncate text-xs font-medium">{person.name}</span></div><span className="shrink-0 text-xs" style={muted}>{person.calls} calls · {person.contacts} leads</span></div>)}</div> : <p className="mt-4 text-xs" style={muted}>Call activity will appear here when the team logs outreach.</p>}</section>
      <section className={card}><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">New leads</h2><span className="text-xs" style={muted}>{leads.length}</span></div>{leads.length ? <div className="space-y-2">{leads.slice(0, 8).map((lead) => <Link key={lead.id} href={`/clients/${lead.id}`} className="block rounded-lg px-2 py-2 hover:bg-black/[.03] dark:hover:bg-white/[.04]"><span className="block text-xs font-medium">{lead.name}</span><span className="mt-1 block text-[11px]" style={muted}>{lead.industry ?? "Uncategorized"} · {lead.email ?? lead.phone ?? "No contact details"}</span></Link>)}</div> : <Empty title="No open leads" detail="Add a lead to start tracking prospect activity."/>}</section></div></div>
  </div>;
}

export function FeaturePreferencesWorkspace() {
  const [features, setFeatures] = useState<Row[]>([]); const [canManage, setCanManage] = useState(false); const [error, setError] = useState(""); const [busy, setBusy] = useState<string | null>(null);
  const refresh = useCallback(async () => { const r = await api("/features"); setFeatures(r.data); setCanManage(Boolean(r.canManageWorkspace)); }, []);
  useEffect(() => { void refresh().catch((e: Error) => setError(e.message)); }, [refresh]);
  async function toggle(feature: Row, level: "workspace" | "personal") { const key = `${level}:${feature.key}`; setBusy(key); setError(""); try { await api(level === "workspace" ? `/features/${feature.key}` : "/me/features", { method: "PATCH", body: JSON.stringify(level === "workspace" ? { enabled: !feature.enabled } : { key: feature.key, enabled: !feature.personalEnabled }) }); await refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); } }
  return <div><Heading title="Features & preferences" description="Choose which work areas are available to the workspace and which ones appear in your navigation."/>{error && <div className="mb-4"><ErrorLine message={error}/></div>}<div className="space-y-3">{features.map((feature) => <section className={`${card} flex flex-wrap items-center justify-between gap-4`} key={feature.key}><div className="min-w-0"><p className="text-sm font-semibold">{feature.label}</p><p className="mt-1 max-w-xl text-xs leading-5" style={muted}>{feature.description}</p></div><div className="flex flex-wrap items-center gap-3">{canManage && <button disabled={busy !== null} onClick={() => void toggle(feature, "workspace")} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"><span className={`h-2 w-2 rounded-full ${feature.enabled ? "bg-green-600" : "bg-gray-400"}`}/>{feature.enabled ? "Available to team" : "Disabled for team"}</button>}<button disabled={busy !== null || !feature.enabled} onClick={() => void toggle(feature, "personal")} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"><span className={`h-2 w-2 rounded-full ${feature.personalEnabled ? "bg-[var(--accent)]" : "bg-gray-400"}`}/>{feature.personalEnabled ? "In my navigation" : "Hidden for me"}</button></div></section>)}</div><p className="mt-4 text-xs leading-5" style={muted}>Workspace switches hide a feature for everyone without deleting its records. Personal preferences only affect your navigation.</p></div>;
}
