import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import { and, desc, eq, gte, inArray, isNull, lt, or } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@vallyron/db";
import { RequirePermission } from "../../common/access.guard.js";

type UserRequest = { userId: string };
const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable();
function read<T>(result: z.SafeParseReturnType<unknown, T>): T {
  if (!result.success) throw new BadRequestException(result.error.issues[0]?.message ?? "Invalid input");
  return result.data;
}
const projectInput = z.object({
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(5000).optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  status: z.enum(["planned", "active", "paused", "complete"]).default("planned"),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  health: z.enum(["on_track", "at_risk", "off_track"]).default("on_track"),
  startDate: dateText,
  endDate: dateText,
});
const taskInput = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(3000).optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  dueDate: dateText,
});
const updateInput = z.object({
  summary: z.string().trim().min(2).max(200),
  body: z.string().trim().max(5000).optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  taskId: z.string().uuid().optional().nullable(),
  kind: z.enum(["update", "blocker", "decision", "note"]).default("update"),
});
const marketingInput = z.object({
  clientId: z.string().uuid().optional().nullable(),
  type: z.enum(["call", "email", "meeting", "social"]).default("call"),
  outcome: z.enum(["connected", "no_answer", "voicemail", "qualified", "follow_up", "not_interested"]).default("connected"),
  notes: z.string().trim().max(3000).optional().nullable(),
  followUpAt: dateText,
});

@Controller()
export class WorkController {
  @Get("projects")
  @RequirePermission("projects", "view")
  async projects() {
    const rows = await db
      .select({
        id: schema.projects.id, name: schema.projects.name, description: schema.projects.description,
        status: schema.projects.status, priority: schema.projects.priority, health: schema.projects.health,
        startDate: schema.projects.startDate, endDate: schema.projects.endDate,
        clientId: schema.projects.clientId, clientName: schema.clients.name,
        ownerId: schema.projects.ownerId, ownerName: schema.users.name,
        updatedAt: schema.projects.updatedAt,
      })
      .from(schema.projects)
      .leftJoin(schema.clients, eq(schema.projects.clientId, schema.clients.id))
      .leftJoin(schema.users, eq(schema.projects.ownerId, schema.users.id))
      .where(isNull(schema.projects.deletedAt))
      .orderBy(desc(schema.projects.updatedAt));
    const taskRows = rows.length ? await db.select({ projectId: schema.tasks.projectId, status: schema.tasks.status }).from(schema.tasks).where(and(inArray(schema.tasks.projectId, rows.map((x) => x.id)), isNull(schema.tasks.deletedAt))) : [];
    const metrics = new Map<string, { total: number; done: number }>();
    for (const task of taskRows) if (task.projectId) {
      const item = metrics.get(task.projectId) ?? { total: 0, done: 0 };
      item.total++;
      if (task.status === "done") item.done++;
      metrics.set(task.projectId, item);
    }
    return { data: rows.map((row) => ({ ...row, taskCount: metrics.get(row.id)?.total ?? 0, completedCount: metrics.get(row.id)?.done ?? 0 })) };
  }

  @Get("projects/:id")
  @RequirePermission("projects", "view")
  async project(@Param("id", ParseUUIDPipe) id: string) {
    const [project] = await db.select({
      id: schema.projects.id, name: schema.projects.name, description: schema.projects.description,
      status: schema.projects.status, priority: schema.projects.priority, health: schema.projects.health,
      startDate: schema.projects.startDate, endDate: schema.projects.endDate,
      clientId: schema.projects.clientId, clientName: schema.clients.name,
      clientIndustry: schema.clients.industry, clientEmail: schema.clients.email,
      clientPhone: schema.clients.phone, clientStatus: schema.clients.status,
      ownerId: schema.projects.ownerId, ownerName: schema.users.name,
    }).from(schema.projects)
      .leftJoin(schema.clients, eq(schema.projects.clientId, schema.clients.id))
      .leftJoin(schema.users, eq(schema.projects.ownerId, schema.users.id))
      .where(and(eq(schema.projects.id, id), isNull(schema.projects.deletedAt))).limit(1);
    if (!project) return { data: null };
    const tasks = await db.select({
      id: schema.tasks.id, title: schema.tasks.title, description: schema.tasks.description,
      status: schema.tasks.status, priority: schema.tasks.priority, dueDate: schema.tasks.dueDate,
      assigneeId: schema.tasks.assigneeId,
      assigneeName: schema.employees.firstName,
    }).from(schema.tasks).leftJoin(schema.employees, eq(schema.tasks.assigneeId, schema.employees.id))
      .where(and(eq(schema.tasks.projectId, id), isNull(schema.tasks.deletedAt))).orderBy(schema.tasks.dueDate);
    const updates = await db.select({
      id: schema.workUpdates.id, kind: schema.workUpdates.kind, summary: schema.workUpdates.summary,
      body: schema.workUpdates.body, createdAt: schema.workUpdates.createdAt,
      authorId: schema.workUpdates.authorId, authorName: schema.users.name,
    }).from(schema.workUpdates).leftJoin(schema.users, eq(schema.workUpdates.authorId, schema.users.id))
      .where(eq(schema.workUpdates.projectId, id)).orderBy(desc(schema.workUpdates.createdAt)).limit(30);
    return { data: { ...project, tasks, updates } };
  }

  @Post("projects")
  @RequirePermission("projects", "create")
  async createProject(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(projectInput.safeParse(body));
    const [project] = await db.insert(schema.projects).values({ ...input, ownerId: req.userId }).returning();
    await db.insert(schema.workUpdates).values({ authorId: req.userId, projectId: project!.id, kind: "decision", summary: `Created project: ${project!.name}` });
    return { data: project };
  }

  @Patch("projects/:id")
  @RequirePermission("projects", "edit")
  async updateProject(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const input = read(projectInput.partial().safeParse(body));
    const [project] = await db.update(schema.projects).set({ ...input, updatedAt: new Date() }).where(eq(schema.projects.id, id)).returning();
    if (!project) return { data: null };
    return { data: project };
  }

  @Get("tasks")
  @RequirePermission("projects", "view")
  async tasks(@Query("scope") scope: string | undefined, @Req() req: UserRequest) {
    let where = isNull(schema.tasks.deletedAt);
    if (scope === "mine") {
      const [employee] = await db.select({ id: schema.employees.id }).from(schema.employees).where(eq(schema.employees.userId, req.userId)).limit(1);
      where = and(where, employee ? or(eq(schema.tasks.assigneeId, employee.id), eq(schema.tasks.createdBy, req.userId)) : eq(schema.tasks.createdBy, req.userId))!;
    }
    const data = await db.select({
      id: schema.tasks.id, title: schema.tasks.title, description: schema.tasks.description,
      status: schema.tasks.status, priority: schema.tasks.priority, dueDate: schema.tasks.dueDate,
      projectId: schema.tasks.projectId, projectName: schema.projects.name,
      assigneeId: schema.tasks.assigneeId,
      assigneeName: schema.employees.firstName,
    }).from(schema.tasks).leftJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
      .leftJoin(schema.employees, eq(schema.tasks.assigneeId, schema.employees.id))
      .where(where).orderBy(schema.tasks.dueDate, desc(schema.tasks.createdAt)).limit(200);
    return { data };
  }

  @Post("me/tasks")
  @RequirePermission("projects", "view")
  async createMyTask(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(taskInput.omit({ assigneeId: true }).safeParse(body));
    const [employee] = await db.select({ id: schema.employees.id }).from(schema.employees).where(eq(schema.employees.userId, req.userId)).limit(1);
    const [task] = await db.insert(schema.tasks).values({ ...input, createdBy: req.userId, assigneeId: employee?.id ?? null }).returning();
    await db.insert(schema.workUpdates).values({
      authorId: req.userId,
      projectId: task!.projectId,
      taskId: task!.id,
      kind: "update",
      summary: `Added todo: ${task!.title}`,
      body: task!.description,
    });
    return { data: task };
  }

  @Post("tasks")
  @RequirePermission("projects", "create")
  async createTask(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(taskInput.safeParse(body));
    const [task] = await db.insert(schema.tasks).values({ ...input, createdBy: req.userId }).returning();
    await db.insert(schema.workUpdates).values({
      authorId: req.userId,
      projectId: task!.projectId,
      taskId: task!.id,
      kind: "update",
      summary: `Added task: ${task!.title}`,
      body: task!.description,
    });
    if (task?.assigneeId) {
      const [target] = await db.select({ userId: schema.employees.userId }).from(schema.employees).where(eq(schema.employees.id, task.assigneeId)).limit(1);
      if (target?.userId && target.userId !== req.userId) await db.insert(schema.workNotifications).values({ recipientId: target.userId, actorId: req.userId, kind: "task_assigned", title: "A task was assigned to you", body: task.title, href: "/my-work" });
    }
    return { data: task };
  }

  @Patch("tasks/:id")
  @RequirePermission("projects", "view")
  async updateTask(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    const input = read(z.object({ status: z.enum(["todo", "in_progress", "blocked", "done"]).optional(), priority: z.enum(["low", "normal", "high", "urgent"]).optional(), title: z.string().trim().min(2).max(200).optional() }).safeParse(body));
    const [task] = await db.select().from(schema.tasks).where(eq(schema.tasks.id, id)).limit(1);
    if (!task) return { data: null };
    const [updated] = await db.update(schema.tasks).set({ ...input, completedAt: input.status === "done" ? new Date() : input.status ? null : task.completedAt, updatedAt: new Date() }).where(eq(schema.tasks.id, id)).returning();
    const changes = [
      input.status && input.status !== task.status ? `Status changed from ${task.status} to ${input.status}` : null,
      input.priority && input.priority !== task.priority ? `Priority changed from ${task.priority} to ${input.priority}` : null,
      input.title && input.title !== task.title ? `Title changed to ${input.title}` : null,
    ].filter(Boolean);
    if (changes.length) {
      await db.insert(schema.workUpdates).values({
        authorId: req.userId,
        projectId: task.projectId,
        taskId: task.id,
        kind: "update",
        summary: `Updated task: ${updated!.title}`,
        body: changes.join(". "),
      });
      if (task.assigneeId) {
        const [assignee] = await db.select({ userId: schema.employees.userId }).from(schema.employees).where(eq(schema.employees.id, task.assigneeId)).limit(1);
        if (assignee?.userId && assignee.userId !== req.userId) await db.insert(schema.workNotifications).values({ recipientId: assignee.userId, actorId: req.userId, kind: "task_update", title: `Task updated: ${updated!.title}`, body: changes.join(". "), href: task.projectId ? `/projects/${task.projectId}` : "/my-work" });
      }
    }
    return { data: updated };
  }

  @Get("activity")
  @RequirePermission("projects", "view")
  async activity(@Query("userId") userId?: string, @Query("projectId") projectId?: string, @Query("date") date?: string) {
    const day = date ? read(dateText.safeParse(date)) : undefined;
    const start = day ? new Date(`${day}T00:00:00.000Z`) : undefined;
    const end = start ? new Date(start.getTime() + 24 * 60 * 60 * 1000) : undefined;
    const where = and(
      userId ? eq(schema.workUpdates.authorId, userId) : undefined,
      projectId ? eq(schema.workUpdates.projectId, projectId) : undefined,
      start ? gte(schema.workUpdates.createdAt, start) : undefined,
      end ? lt(schema.workUpdates.createdAt, end) : undefined,
    );
    const data = await db.select({ id: schema.workUpdates.id, kind: schema.workUpdates.kind, summary: schema.workUpdates.summary, body: schema.workUpdates.body, createdAt: schema.workUpdates.createdAt, authorId: schema.workUpdates.authorId, authorName: schema.users.name, projectId: schema.workUpdates.projectId, projectName: schema.projects.name, taskId: schema.workUpdates.taskId })
      .from(schema.workUpdates).leftJoin(schema.users, eq(schema.workUpdates.authorId, schema.users.id)).leftJoin(schema.projects, eq(schema.workUpdates.projectId, schema.projects.id))
      .where(where).orderBy(desc(schema.workUpdates.createdAt)).limit(100);
    return { data };
  }

  @Post("activity")
  @RequirePermission("projects", "view")
  async addActivity(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(updateInput.safeParse(body));
    const [update] = await db.insert(schema.workUpdates).values({ ...input, authorId: req.userId }).returning();
    if (input.projectId) {
      const [project] = await db.select({ ownerId: schema.projects.ownerId, name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.id, input.projectId)).limit(1);
      const assigned = await db.select({ userId: schema.employees.userId }).from(schema.tasks).innerJoin(schema.employees, eq(schema.tasks.assigneeId, schema.employees.id)).where(and(eq(schema.tasks.projectId, input.projectId), isNull(schema.tasks.deletedAt)));
      const recipients = new Set([project?.ownerId, ...assigned.map((person) => person.userId)].filter((id): id is string => Boolean(id) && id !== req.userId));
      for (const recipientId of recipients) await db.insert(schema.workNotifications).values({ recipientId, actorId: req.userId, kind: "project_update", title: `Update on ${project?.name ?? "a project"}`, body: input.summary, href: `/projects/${input.projectId}` });
    }
    return { data: update };
  }

  @Get("directory")
  @RequirePermission("employees", "view")
  async directory() {
    const data = await db.select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, department: schema.departments.name, employeeId: schema.employees.id })
      .from(schema.users).leftJoin(schema.employees, eq(schema.employees.userId, schema.users.id)).leftJoin(schema.departments, eq(schema.employees.departmentId, schema.departments.id))
      .where(and(isNull(schema.users.deletedAt), eq(schema.users.status, "active"))).orderBy(schema.users.name);
    return { data };
  }

  @Get("messages")
  async messages(@Query("channel") channel: string | undefined, @Query("projectId") projectId: string | undefined, @Query("recipientId") recipientId: string | undefined, @Req() req: UserRequest) {
    let where;
    if (recipientId) where = and(eq(schema.teamMessages.channel, "direct"), or(and(eq(schema.teamMessages.authorId, req.userId), eq(schema.teamMessages.recipientId, recipientId)), and(eq(schema.teamMessages.authorId, recipientId), eq(schema.teamMessages.recipientId, req.userId))));
    else where = and(eq(schema.teamMessages.channel, channel ?? "team"), projectId ? eq(schema.teamMessages.projectId, projectId) : undefined);
    const data = await db.select({ id: schema.teamMessages.id, channel: schema.teamMessages.channel, projectId: schema.teamMessages.projectId, projectName: schema.projects.name, recipientId: schema.teamMessages.recipientId, body: schema.teamMessages.body, createdAt: schema.teamMessages.createdAt, authorId: schema.teamMessages.authorId, authorName: schema.users.name })
      .from(schema.teamMessages).leftJoin(schema.users, eq(schema.teamMessages.authorId, schema.users.id)).leftJoin(schema.projects, eq(schema.teamMessages.projectId, schema.projects.id)).where(where).orderBy(desc(schema.teamMessages.createdAt)).limit(100);
    return { data: data.reverse() };
  }

  @Post("messages")
  async sendMessage(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(z.object({ channel: z.enum(["team", "marketing", "project", "direct"]).default("team"), projectId: z.string().uuid().optional().nullable(), recipientId: z.string().uuid().optional().nullable(), body: z.string().trim().min(1).max(5000) }).safeParse(body));
    if (input.channel === "direct" && !input.recipientId) throw new BadRequestException("Choose a colleague for a direct message");
    if (input.channel === "project" && !input.projectId) throw new BadRequestException("Choose a project for this discussion");
    const [message] = await db.insert(schema.teamMessages).values({ ...input, authorId: req.userId }).returning();
    if (input.recipientId && input.recipientId !== req.userId) await db.insert(schema.workNotifications).values({ recipientId: input.recipientId, actorId: req.userId, kind: "message", title: "New note from a colleague", body: input.body.slice(0, 220), href: "/messages" });
    if (input.channel === "project" && input.projectId) {
      const [project] = await db.select({ ownerId: schema.projects.ownerId, name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.id, input.projectId)).limit(1);
      const assigned = await db.select({ userId: schema.employees.userId }).from(schema.tasks).innerJoin(schema.employees, eq(schema.tasks.assigneeId, schema.employees.id)).where(and(eq(schema.tasks.projectId, input.projectId), isNull(schema.tasks.deletedAt)));
      const recipients = new Set([project?.ownerId, ...assigned.map((person) => person.userId)].filter((id): id is string => Boolean(id) && id !== req.userId));
      for (const recipientId of recipients) await db.insert(schema.workNotifications).values({ recipientId, actorId: req.userId, kind: "project_message", title: `New discussion on ${project?.name ?? "a project"}`, body: input.body.slice(0, 220), href: `/projects/${input.projectId}` });
    }
    return { data: message };
  }

  @Get("marketing")
  @RequirePermission("clients", "view")
  async marketing() {
    const clients = await db.select({ id: schema.clients.id, name: schema.clients.name, status: schema.clients.status, industry: schema.clients.industry, email: schema.clients.email, phone: schema.clients.phone, ownerId: schema.clients.ownerId, createdAt: schema.clients.createdAt }).from(schema.clients).where(and(eq(schema.clients.status, "lead"), isNull(schema.clients.deletedAt))).orderBy(desc(schema.clients.createdAt));
    const clientDirectory = await db.select({ id: schema.clients.id, name: schema.clients.name, status: schema.clients.status }).from(schema.clients).where(isNull(schema.clients.deletedAt)).orderBy(schema.clients.name);
    const activities = await db.select({ id: schema.marketingActivities.id, type: schema.marketingActivities.type, outcome: schema.marketingActivities.outcome, notes: schema.marketingActivities.notes, followUpAt: schema.marketingActivities.followUpAt, contactedAt: schema.marketingActivities.contactedAt, clientId: schema.marketingActivities.clientId, clientName: schema.clients.name, actorId: schema.marketingActivities.actorId, actorName: schema.users.name }).from(schema.marketingActivities).leftJoin(schema.clients, eq(schema.marketingActivities.clientId, schema.clients.id)).leftJoin(schema.users, eq(schema.marketingActivities.actorId, schema.users.id)).orderBy(desc(schema.marketingActivities.contactedAt)).limit(150);
    const people = new Map<string, { name: string | null; calls: number; contacts: Set<string> }>();
    for (const activity of activities) if (activity.type === "call") { const x = people.get(activity.actorId) ?? { name: activity.actorName, calls: 0, contacts: new Set<string>() }; x.calls++; if (activity.clientId) x.contacts.add(activity.clientId); people.set(activity.actorId, x); }
    return { data: { leads: clients, clients: clientDirectory, activities, team: [...people.entries()].map(([userId, x]) => ({ userId, name: x.name, calls: x.calls, contacts: x.contacts.size })) } };
  }

  @Post("marketing/leads")
  @RequirePermission("clients", "create")
  async createLead(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(z.object({ name: z.string().trim().min(2).max(200), industry: z.string().trim().max(100).optional(), email: z.string().email().or(z.literal("")).optional(), phone: z.string().trim().max(30).optional() }).safeParse(body));
    const [client] = await db.insert(schema.clients).values({ ...input, status: "lead", ownerId: req.userId }).returning();
    return { data: client };
  }

  @Post("marketing/activities")
  @RequirePermission("clients", "view")
  async logMarketingActivity(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(marketingInput.safeParse(body));
    const [activity] = await db.insert(schema.marketingActivities).values({ ...input, actorId: req.userId }).returning();
    return { data: activity };
  }

  @Get("notifications")
  async notifications(@Req() req: UserRequest) {
    const data = await db.select().from(schema.workNotifications).where(eq(schema.workNotifications.recipientId, req.userId)).orderBy(desc(schema.workNotifications.createdAt)).limit(50);
    return { data, unreadCount: data.filter((x) => !x.readAt).length };
  }

  @Patch("notifications/read")
  async markNotificationsRead(@Req() req: UserRequest) {
    await db.update(schema.workNotifications).set({ readAt: new Date() }).where(and(eq(schema.workNotifications.recipientId, req.userId), isNull(schema.workNotifications.readAt)));
    return { data: { success: true } };
  }

  @Get("features")
  async features(@Req() req: UserRequest) {
    const rows = await db.select().from(schema.workspaceFeatures).orderBy(schema.workspaceFeatures.key);
    const preferences = await db.select().from(schema.userFeaturePreferences).where(eq(schema.userFeaturePreferences.userId, req.userId));
    const personal = new Map(preferences.map((x) => [x.featureKey, x.enabled]));
    return { data: rows.map((x) => ({ ...x, personalEnabled: personal.get(x.key) ?? true, available: x.enabled && (personal.get(x.key) ?? true) })), canManageWorkspace: true };
  }

  @Patch("features/:key")
  async setWorkspaceFeature(@Param("key") key: string, @Body() body: unknown, @Req() req: UserRequest) {
    const input = read(z.object({ enabled: z.boolean() }).safeParse(body));
    const [row] = await db.update(schema.workspaceFeatures).set({ enabled: input.enabled, updatedBy: req.userId, updatedAt: new Date() }).where(eq(schema.workspaceFeatures.key, key)).returning();
    if (!row) throw new BadRequestException("Unknown feature key");
    return { data: row };
  }

  @Patch("me/features")
  async setPersonalFeature(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(z.object({ key: z.string().min(1).max(40), enabled: z.boolean() }).safeParse(body));
    const [row] = await db.insert(schema.userFeaturePreferences).values({ userId: req.userId, featureKey: input.key, enabled: input.enabled, updatedAt: new Date() }).onConflictDoUpdate({ target: [schema.userFeaturePreferences.userId, schema.userFeaturePreferences.featureKey], set: { enabled: input.enabled, updatedAt: new Date() } }).returning();
    return { data: row };
  }

  @Get("home")
  @RequirePermission("dashboard", "view")
  async home(@Req() req: UserRequest) {
    const [employee] = await db.select({ id: schema.employees.id }).from(schema.employees).where(eq(schema.employees.userId, req.userId)).limit(1);
    const tasks = await db.select({ id: schema.tasks.id, title: schema.tasks.title, status: schema.tasks.status, dueDate: schema.tasks.dueDate, priority: schema.tasks.priority, projectId: schema.tasks.projectId, projectName: schema.projects.name }).from(schema.tasks).leftJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id)).where(and(employee ? eq(schema.tasks.assigneeId, employee.id) : eq(schema.tasks.createdBy, req.userId), isNull(schema.tasks.deletedAt))).orderBy(schema.tasks.dueDate).limit(12);
    const activities = await db.select({ id: schema.workUpdates.id, kind: schema.workUpdates.kind, summary: schema.workUpdates.summary, body: schema.workUpdates.body, createdAt: schema.workUpdates.createdAt, authorName: schema.users.name, projectName: schema.projects.name }).from(schema.workUpdates).leftJoin(schema.users, eq(schema.workUpdates.authorId, schema.users.id)).leftJoin(schema.projects, eq(schema.workUpdates.projectId, schema.projects.id)).where(eq(schema.workUpdates.authorId, req.userId)).orderBy(desc(schema.workUpdates.createdAt)).limit(12);
    const messages = await db.select({ id: schema.teamMessages.id, body: schema.teamMessages.body, channel: schema.teamMessages.channel, projectId: schema.teamMessages.projectId, projectName: schema.projects.name, createdAt: schema.teamMessages.createdAt, authorId: schema.teamMessages.authorId, authorName: schema.users.name }).from(schema.teamMessages).leftJoin(schema.users, eq(schema.teamMessages.authorId, schema.users.id)).leftJoin(schema.projects, eq(schema.teamMessages.projectId, schema.projects.id)).where(or(eq(schema.teamMessages.channel, "team"), eq(schema.teamMessages.channel, "marketing"), eq(schema.teamMessages.channel, "project"), eq(schema.teamMessages.authorId, req.userId), eq(schema.teamMessages.recipientId, req.userId))).orderBy(desc(schema.teamMessages.createdAt)).limit(8);
    const notifications = await db.select().from(schema.workNotifications).where(and(eq(schema.workNotifications.recipientId, req.userId), isNull(schema.workNotifications.readAt))).orderBy(desc(schema.workNotifications.createdAt)).limit(8);
    return { data: { tasks, activities, messages, notifications, unreadCount: notifications.length, openTaskCount: tasks.filter((x) => x.status !== "done").length } };
  }
}
