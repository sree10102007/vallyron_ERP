import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { and, count, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, getUserAccess, schema } from "@vallyron/db";
import { RequirePermission } from "../../common/access.guard.js";
import { projectLinkInput } from "./project-link-rules.js";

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
const taskKind = z.string().trim().min(1).max(60).default("work");
const taskInput = z.object({
  kind: taskKind,
  clientId: z.string().uuid().optional().nullable(),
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
    const links = await db.select({
      id: schema.projectLinks.id, title: schema.projectLinks.title, url: schema.projectLinks.url,
      description: schema.projectLinks.description, createdAt: schema.projectLinks.createdAt,
      createdBy: schema.projectLinks.createdBy, createdByName: schema.users.name,
    }).from(schema.projectLinks).leftJoin(schema.users, eq(schema.projectLinks.createdBy, schema.users.id))
      .where(and(eq(schema.projectLinks.projectId, id), isNull(schema.projectLinks.deletedAt)))
      .orderBy(desc(schema.projectLinks.createdAt)).limit(50);
    return { data: { ...project, tasks, updates, links } };
  }

  @Post("projects/:id/links")
  @RequirePermission("projects", "edit")
  async createProjectLink(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    const input = read(projectLinkInput.safeParse(body));
    const [project] = await db.select({ id: schema.projects.id, name: schema.projects.name })
      .from(schema.projects).where(and(eq(schema.projects.id, id), isNull(schema.projects.deletedAt))).limit(1);
    if (!project) throw new NotFoundException("Project not found.");
    const [link] = await db.transaction(async (tx) => {
      const [created] = await tx.insert(schema.projectLinks).values({
        ...input, projectId: id, createdBy: req.userId,
      }).onConflictDoNothing().returning();
      if (!created) throw new BadRequestException("This link already exists on the project.");
      await tx.insert(schema.auditLogs).values({
        actorId: req.userId, module: "projects", action: "create", recordId: created.id,
        summary: "Added project link: " + created.title, after: created,
      });
      return [created];
    });
    return { data: link };
  }

  @Delete("projects/:id/links/:linkId")
  @RequirePermission("projects", "edit")
  async removeProjectLink(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("linkId", ParseUUIDPipe) linkId: string,
    @Req() req: UserRequest,
  ) {
    const link = await db.transaction(async (tx) => {
      const [deleted] = await tx
        .update(schema.projectLinks)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(schema.projectLinks.id, linkId),
            eq(schema.projectLinks.projectId, id),
            isNull(schema.projectLinks.deletedAt),
          ),
        )
        .returning();
      if (!deleted) throw new NotFoundException("Project link not found.");

      await tx.insert(schema.auditLogs).values({
        actorId: req.userId,
        module: "projects",
        action: "delete",
        recordId: deleted.id,
        summary: "Removed project link: " + deleted.title,
        before: deleted,
      });
      return deleted;
    });

    return { data: { success: true, id: link.id } };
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
  async tasks(@Query("scope") scope: string | undefined, @Query("focus") focus: string | undefined, @Req() req: UserRequest) {
    const focusedId = z.string().uuid().safeParse(focus);
    const order = focusedId.success ? [desc(sql`${schema.tasks.id} = ${focusedId.data}`)] : [];
    let where = isNull(schema.tasks.deletedAt);
    if (scope === "mine") {
      const [employee] = await db.select({ id: schema.employees.id }).from(schema.employees).where(eq(schema.employees.userId, req.userId)).limit(1);
      where = and(where, employee ? or(eq(schema.tasks.assigneeId, employee.id), eq(schema.tasks.createdBy, req.userId)) : eq(schema.tasks.createdBy, req.userId))!;
    }
    const data = await db.select({
      id: schema.tasks.id, title: schema.tasks.title, description: schema.tasks.description,
      status: schema.tasks.status, priority: schema.tasks.priority, dueDate: schema.tasks.dueDate,
      projectId: schema.tasks.projectId, projectName: schema.projects.name,
      clientId: schema.tasks.clientId, clientName: schema.clients.name, kind: schema.tasks.kind,
      createdBy: schema.tasks.createdBy, assignedToMe: sql<boolean>`coalesce(${schema.employees.userId} = ${req.userId}, false)`,
      assigneeId: schema.tasks.assigneeId,
      assigneeName: schema.employees.firstName,
    }).from(schema.tasks).leftJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
      .leftJoin(schema.employees, eq(schema.tasks.assigneeId, schema.employees.id))
      .leftJoin(schema.clients, and(eq(schema.tasks.clientId, schema.clients.id), isNull(schema.clients.deletedAt)))
      .where(where).orderBy(...order, schema.tasks.dueDate, desc(schema.tasks.createdAt)).limit(200);
    return { data };
  }

  @Post("me/tasks")
  @RequirePermission("projects", "view")
  async createMyTask(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(taskInput.omit({ assigneeId: true, clientId: true }).safeParse(body));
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
    const { assignToSelf, ...input } = read(taskInput.extend({ assignToSelf: z.boolean().optional() }).safeParse(body));
    if (input.clientId) {
      const access = await getUserAccess(req.userId);
      if (!access.some((row) => row.role === "super_admin" || (row.module === "clients" && row.action === "view")))
        throw new ForbiddenException("Client access is required to link a client.");
    }
    const [self] = assignToSelf && !input.assigneeId ? await db.select({ id: schema.employees.id }).from(schema.employees)
      .where(and(eq(schema.employees.userId, req.userId), isNull(schema.employees.deletedAt))) : [];
    const assigneeId = input.assigneeId ?? self?.id ?? null;
    const [target] = assigneeId ? await db.select({ userId: schema.users.id })
      .from(schema.employees).innerJoin(schema.users, eq(schema.employees.userId, schema.users.id))
      .where(and(eq(schema.employees.id, assigneeId), isNull(schema.employees.deletedAt),
        isNull(schema.users.deletedAt), eq(schema.users.status, "active"))) : [];
    if (assigneeId && !target) throw new BadRequestException("Choose a teammate with an active workspace account.");
    if (target) {
      const access = await getUserAccess(target.userId);
      const isAdmin = access.some((row) => row.role === "super_admin");
      if (!isAdmin && !access.some((row) => row.module === "projects" && row.action === "view"))
        throw new BadRequestException("This teammate needs access to My work before they can receive an assignment.");
      if (input.clientId && !isAdmin && !access.some((row) => row.module === "clients" && row.action === "view"))
        throw new BadRequestException("Choose a teammate who has access to client records for outreach.");
    }
    const task = await db.transaction(async (tx) => {
      if (input.clientId) {
        const [client] = await tx.select({ id: schema.clients.id }).from(schema.clients)
          .where(and(eq(schema.clients.id, input.clientId), isNull(schema.clients.deletedAt)));
        if (!client) throw new BadRequestException("Choose an active client.");
      }
      const [created] = await tx.insert(schema.tasks).values({ ...input, assigneeId, createdBy: req.userId }).returning();
      await tx.insert(schema.workUpdates).values({
        authorId: req.userId, projectId: created!.projectId, taskId: created!.id,
        kind: "update", summary: `Added task: ${created!.title}`, body: created!.description,
      });
      if (target && target.userId !== req.userId) {
        await tx.insert(schema.workNotifications).values({
          recipientId: target.userId, actorId: req.userId, kind: "task_assigned",
          title: "A task was assigned to you", body: created!.title, href: `/my-work?task=${created!.id}`,
        });
      }
      return created;
    });
    return { data: task };
  }

  @Get("task-types")
  @RequirePermission("projects", "view")
  async taskTypes(@Req() req: UserRequest) {
    const normalized = sql`lower(${schema.tasks.kind})`;
    const uses = count();
    const data = await db.select({
      name: sql<string>`min(${schema.tasks.kind})`, uses,
    }).from(schema.tasks)
      .where(and(eq(schema.tasks.createdBy, req.userId), isNull(schema.tasks.deletedAt), sql`${normalized} <> 'work'`))
      .groupBy(normalized)
      .having(sql`${uses} >= 2`)
      .orderBy(desc(uses), normalized)
      .limit(8);
    return { data };
  }

  @Get("task-assignees")
  @RequirePermission("projects", "create")
  async taskAssignees(@Req() req: UserRequest) {
    const data = await db.selectDistinct({ id: schema.employees.id, name: schema.users.name })
      .from(schema.employees).innerJoin(schema.users, eq(schema.employees.userId, schema.users.id))
      .innerJoin(schema.userRoles, eq(schema.users.id, schema.userRoles.userId))
      .innerJoin(schema.roles, eq(schema.userRoles.roleId, schema.roles.id))
      .leftJoin(schema.rolePermissions, eq(schema.roles.id, schema.rolePermissions.roleId))
      .leftJoin(schema.permissions, eq(schema.rolePermissions.permissionId, schema.permissions.id))
      .where(and(ne(schema.users.id, req.userId), isNull(schema.employees.deletedAt), isNull(schema.users.deletedAt), eq(schema.users.status, "active"),
        or(eq(schema.roles.key, "super_admin"), and(eq(schema.permissions.module, "projects"), eq(schema.permissions.action, "view")))))
      .orderBy(schema.users.name);
    return { data };
  }

  @Get("task-clients")
  @RequirePermission("clients", "view")
  async taskClients() {
    const data = await db.select({ id: schema.clients.id, name: schema.clients.name })
      .from(schema.clients).where(isNull(schema.clients.deletedAt)).orderBy(schema.clients.name);
    return { data };
  }

  @Patch("tasks/:id")
  @RequirePermission("projects", "view")
  async updateTask(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    const input = read(z.object({ status: z.enum(["todo", "in_progress", "blocked", "done"]).optional(), priority: z.enum(["low", "normal", "high", "urgent"]).optional(), title: z.string().trim().min(2).max(200).optional() }).safeParse(body));
    const [task] = await db.select().from(schema.tasks).where(eq(schema.tasks.id, id)).limit(1);
    if (!task || task.deletedAt) throw new NotFoundException("Task not found.");
    const [assignee] = task.assigneeId ? await db.select({ userId: schema.employees.userId })
      .from(schema.employees).where(eq(schema.employees.id, task.assigneeId)) : [];
    if (task.createdBy !== req.userId && assignee?.userId !== req.userId) {
      const access = await getUserAccess(req.userId);
      if (!access.some((row) => row.role === "super_admin" || (row.module === "projects" && row.action === "edit")))
        throw new ForbiddenException("Only the assignee, creator, or a project editor can update this task.");
    }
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
      const recipients = new Set([assignee?.userId, task.createdBy]);
      for (const recipientId of recipients) {
        if (recipientId && recipientId !== req.userId) await db.insert(schema.workNotifications).values({
          recipientId, actorId: req.userId, kind: "task_update", title: `Task updated: ${updated!.title}`,
          body: changes.join(". "), href: `/my-work?task=${task.id}`,
        });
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

  @Get("message-channels")
  @RequirePermission("dashboard", "view")
  async messageChannels(@Req() req: UserRequest) {
    const teamIds = db.select({ teamId: schema.teamMembers.teamId }).from(schema.teamMembers)
      .where(eq(schema.teamMembers.userId, req.userId));
    const data = await db.select({
      id: schema.messageChannels.id,
      name: schema.messageChannels.name,
      description: schema.messageChannels.description,
      teamId: schema.messageChannels.teamId,
      teamName: schema.teams.name,
    }).from(schema.messageChannels)
      .leftJoin(schema.teams, eq(schema.messageChannels.teamId, schema.teams.id))
      .where(or(
        isNull(schema.messageChannels.teamId),
        and(isNull(schema.teams.deletedAt), inArray(schema.messageChannels.teamId, teamIds)),
      ))
      .orderBy(schema.messageChannels.nameKey);
    return { data };
  }

  @Post("message-channels")
  @RequirePermission("dashboard", "view")
  async createMessageChannel(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(z.object({
      name: z.string().trim().min(1).max(60).transform((name) => name.replace(/\s+/g, " ")),
      description: z.string().trim().max(200).optional(),
      teamId: z.string().uuid().optional().nullable(),
    }).safeParse(body));
    let teamName: string | null = null;
    if (input.teamId) {
      const [membership] = await db.select({
        teamId: schema.teamMembers.teamId,
        teamName: schema.teams.name,
      }).from(schema.teamMembers)
        .innerJoin(schema.teams, eq(schema.teamMembers.teamId, schema.teams.id))
        .where(and(
          eq(schema.teamMembers.teamId, input.teamId),
          eq(schema.teamMembers.userId, req.userId),
          isNull(schema.teams.deletedAt),
        )).limit(1);
      if (!membership) throw new ForbiddenException("Join an active team before creating its channel.");
      teamName = membership.teamName;
    }
    const nameKey = input.name.toLowerCase();
    if (["team", "marketing", "direct", "direct notes"].includes(nameKey))
      throw new BadRequestException("Choose a name different from the built-in channels.");
    const [channel] = await db.insert(schema.messageChannels)
      .values({ ...input, description: input.description || null, teamId: input.teamId || null, nameKey, createdBy: req.userId })
      .onConflictDoNothing({ target: schema.messageChannels.nameKey })
      .returning({
        id: schema.messageChannels.id,
        name: schema.messageChannels.name,
        description: schema.messageChannels.description,
        teamId: schema.messageChannels.teamId,
      });
    if (!channel) throw new BadRequestException("A channel with this name already exists.");
    return { data: { ...channel, teamName } };
  }

  private async ensureMessageChannel(channelId: string, userId: string) {
    const access = await getUserAccess(userId);
    if (!access.some((row) => row.role === "super_admin" || (row.module === "dashboard" && row.action === "view")))
      throw new ForbiddenException("You do not have access to workspace channels.");
    const [channel] = await db.select({
      id: schema.messageChannels.id,
      teamId: schema.messageChannels.teamId,
      teamDeletedAt: schema.teams.deletedAt,
    }).from(schema.messageChannels)
      .leftJoin(schema.teams, eq(schema.messageChannels.teamId, schema.teams.id))
      .where(eq(schema.messageChannels.id, channelId));
    if (!channel || (channel.teamId && channel.teamDeletedAt)) throw new NotFoundException("Channel not found.");
    if (channel.teamId) {
      const [membership] = await db.select({ teamId: schema.teamMembers.teamId }).from(schema.teamMembers)
        .where(and(eq(schema.teamMembers.teamId, channel.teamId), eq(schema.teamMembers.userId, userId))).limit(1);
      if (!membership) throw new ForbiddenException("This channel is available to its team members only.");
    }
  }

  @Get("messages")
  async messages(
    @Query("channel") channel: string | undefined,
    @Query("projectId") projectId: string | undefined,
    @Query("recipientId") recipientId: string | undefined,
    @Query("channelId") channelId: string | undefined,
    @Req() req: UserRequest,
  ) {
    let where;
    if (channelId) {
      const id = read(z.string().uuid().safeParse(channelId));
      await this.ensureMessageChannel(id, req.userId);
      where = and(eq(schema.teamMessages.channel, "custom"), eq(schema.teamMessages.channelId, id));
    } else if (recipientId) {
      const id = read(z.string().uuid().safeParse(recipientId));
      where = and(eq(schema.teamMessages.channel, "direct"), or(
        and(eq(schema.teamMessages.authorId, req.userId), eq(schema.teamMessages.recipientId, id)),
        and(eq(schema.teamMessages.authorId, id), eq(schema.teamMessages.recipientId, req.userId)),
      ));
    } else {
      const kind = read(z.enum(["team", "marketing", "project"]).default("team").safeParse(channel));
      const id = kind === "project" ? read(z.string().uuid().safeParse(projectId)) : undefined;
      where = and(eq(schema.teamMessages.channel, kind), id ? eq(schema.teamMessages.projectId, id) : undefined);
    }
    const data = await db.select({ id: schema.teamMessages.id, channel: schema.teamMessages.channel, projectId: schema.teamMessages.projectId, projectName: schema.projects.name, recipientId: schema.teamMessages.recipientId, body: schema.teamMessages.body, createdAt: schema.teamMessages.createdAt, authorId: schema.teamMessages.authorId, authorName: schema.users.name })
      .from(schema.teamMessages).leftJoin(schema.users, eq(schema.teamMessages.authorId, schema.users.id)).leftJoin(schema.projects, eq(schema.teamMessages.projectId, schema.projects.id)).where(where).orderBy(desc(schema.teamMessages.createdAt)).limit(100);
    return { data: data.reverse() };
  }

  @Post("messages")
  async sendMessage(@Body() body: unknown, @Req() req: UserRequest) {
    const input = read(z.object({ channel: z.enum(["team", "marketing", "project", "direct", "custom"]).default("team"), channelId: z.string().uuid().optional().nullable(), projectId: z.string().uuid().optional().nullable(), recipientId: z.string().uuid().optional().nullable(), body: z.string().trim().min(1).max(5000) }).safeParse(body));
    if (input.channel === "direct" && !input.recipientId) throw new BadRequestException("Choose a colleague for a direct message");
    if (input.channel === "project" && !input.projectId) throw new BadRequestException("Choose a project for this discussion");
    if (input.channel === "custom") {
      if (!input.channelId) throw new BadRequestException("Choose a channel for this message.");
      await this.ensureMessageChannel(input.channelId, req.userId);
    }
    const [message] = await db.insert(schema.teamMessages).values({
      channel: input.channel,
      body: input.body,
      channelId: input.channel === "custom" ? input.channelId : null,
      projectId: input.channel === "project" ? input.projectId : null,
      recipientId: input.channel === "direct" ? input.recipientId : null,
      authorId: req.userId,
    }).returning();
    if (input.channel === "direct" && input.recipientId && input.recipientId !== req.userId) await db.insert(schema.workNotifications).values({ recipientId: input.recipientId, actorId: req.userId, kind: "message", title: "New note from a colleague", body: input.body.slice(0, 220), href: "/messages" });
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
    const activities = await db.select({ id: schema.marketingActivities.id, type: schema.marketingActivities.type, outcome: schema.marketingActivities.outcome, notes: schema.marketingActivities.notes, followUpAt: schema.marketingActivities.followUpAt, contactedAt: schema.marketingActivities.contactedAt, clientId: schema.marketingActivities.clientId, clientName: schema.clients.name, clientEmail: schema.clients.email, clientPhone: schema.clients.phone, actorId: schema.marketingActivities.actorId, actorName: schema.users.name }).from(schema.marketingActivities).leftJoin(schema.clients, eq(schema.marketingActivities.clientId, schema.clients.id)).leftJoin(schema.users, eq(schema.marketingActivities.actorId, schema.users.id)).orderBy(desc(schema.marketingActivities.contactedAt)).limit(150);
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
    const openWork = and(
      or(
        employee ? eq(schema.tasks.assigneeId, employee.id) : undefined,
        and(isNull(schema.tasks.assigneeId), eq(schema.tasks.createdBy, req.userId)),
      ),
      isNull(schema.tasks.deletedAt),
      ne(schema.tasks.status, "done"),
    );
    const unread = and(eq(schema.workNotifications.recipientId, req.userId), isNull(schema.workNotifications.readAt));
    const [tasks, activities, messages, notifications, [taskCount], [notificationCount]] = await Promise.all([
      db.select({ id: schema.tasks.id, title: schema.tasks.title, status: schema.tasks.status, dueDate: schema.tasks.dueDate, priority: schema.tasks.priority, projectId: schema.tasks.projectId, projectName: schema.projects.name }).from(schema.tasks).leftJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id)).where(openWork).orderBy(schema.tasks.dueDate).limit(7),
      db.select({ id: schema.workUpdates.id, kind: schema.workUpdates.kind, summary: schema.workUpdates.summary, body: schema.workUpdates.body, createdAt: schema.workUpdates.createdAt, authorName: schema.users.name, projectName: schema.projects.name }).from(schema.workUpdates).leftJoin(schema.users, eq(schema.workUpdates.authorId, schema.users.id)).leftJoin(schema.projects, eq(schema.workUpdates.projectId, schema.projects.id)).where(eq(schema.workUpdates.authorId, req.userId)).orderBy(desc(schema.workUpdates.createdAt)).limit(12),
      db.select({ id: schema.teamMessages.id, body: schema.teamMessages.body, channel: schema.teamMessages.channel, projectId: schema.teamMessages.projectId, projectName: schema.projects.name, createdAt: schema.teamMessages.createdAt, authorId: schema.teamMessages.authorId, authorName: schema.users.name }).from(schema.teamMessages).leftJoin(schema.users, eq(schema.teamMessages.authorId, schema.users.id)).leftJoin(schema.projects, eq(schema.teamMessages.projectId, schema.projects.id)).where(or(eq(schema.teamMessages.channel, "team"), eq(schema.teamMessages.channel, "marketing"), eq(schema.teamMessages.channel, "project"), eq(schema.teamMessages.authorId, req.userId), eq(schema.teamMessages.recipientId, req.userId))).orderBy(desc(schema.teamMessages.createdAt)).limit(8),
      db.select().from(schema.workNotifications).where(unread).orderBy(desc(schema.workNotifications.createdAt)).limit(8),
      db.select({ total: count() }).from(schema.tasks).where(openWork),
      db.select({ total: count() }).from(schema.workNotifications).where(unread),
    ]);
    return { data: { tasks, activities, messages, notifications, unreadCount: notificationCount?.total ?? 0, openTaskCount: taskCount?.total ?? 0 } };
  }
}
