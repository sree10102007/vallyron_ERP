import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@vallyron/db";
import type { CreateProjectInput, CreateTaskInput, UpdateProjectInput, UpdateTaskInput } from "@vallyron/shared";

const dateValue = (value: Date | undefined) => (value ? value.toISOString().slice(0, 10) : undefined);

@Injectable()
export class ProjectsService {
  private async requireClient(tx: Pick<typeof db, "select">, clientId: string) {
    const [client] = await tx
      .select({ id: schema.clients.id, name: schema.clients.name })
      .from(schema.clients)
      .where(and(eq(schema.clients.id, clientId), eq(schema.clients.status, "active"), isNull(schema.clients.deletedAt)))
      .limit(1);
    if (!client)
      throw new BadRequestException({ error: { code: "INVALID_CLIENT", message: "Choose an active client" } });
    return client;
  }

  private async requireEmployee(tx: Pick<typeof db, "select">, employeeId: string) {
    const [employee] = await tx
      .select({ id: schema.employees.id, firstName: schema.employees.firstName, lastName: schema.employees.lastName })
      .from(schema.employees)
      .where(and(eq(schema.employees.id, employeeId), eq(schema.employees.status, "active"), isNull(schema.employees.deletedAt)))
      .limit(1);
    if (!employee)
      throw new BadRequestException({ error: { code: "INVALID_ASSIGNEE", message: "Choose an active employee" } });
    return employee;
  }

  private async requireProject(tx: Pick<typeof db, "select">, id: string) {
    const [project] = await tx
      .select()
      .from(schema.projects)
      .where(and(eq(schema.projects.id, id), isNull(schema.projects.deletedAt)))
      .limit(1);
    if (!project) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Project not found" } });
    return project;
  }

  private validateDates(startDate?: Date | string | null, endDate?: Date | string | null) {
    if (startDate && endDate && new Date(startDate) > new Date(endDate))
      throw new BadRequestException({ error: { code: "INVALID_DATES", message: "Project end date must not be before its start date" } });
  }

  async list(page: number, pageSize: number, search?: string, status?: string, clientId?: string) {
    const condition = and(
      isNull(schema.projects.deletedAt),
      status ? eq(schema.projects.status, status) : undefined,
      clientId ? eq(schema.projects.clientId, clientId) : undefined,
      search
        ? or(ilike(schema.projects.name, `%${search}%`), ilike(schema.clients.name, `%${search}%`))
        : undefined,
    );
    const [data, count] = await Promise.all([
      db
        .select({
          id: schema.projects.id,
          name: schema.projects.name,
          status: schema.projects.status,
          clientId: schema.projects.clientId,
          clientName: schema.clients.name,
          budgetPaise: schema.projects.budgetPaise,
          startDate: schema.projects.startDate,
          endDate: schema.projects.endDate,
          taskCount: sql<number>`count(${schema.tasks.id})`,
        })
        .from(schema.projects)
        .leftJoin(schema.clients, eq(schema.clients.id, schema.projects.clientId))
        .leftJoin(schema.tasks, and(eq(schema.tasks.projectId, schema.projects.id), isNull(schema.tasks.deletedAt)))
        .where(condition)
        .groupBy(schema.projects.id, schema.clients.name)
        .orderBy(desc(schema.projects.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ total: sql<number>`count(*)` }).from(schema.projects).leftJoin(schema.clients, eq(schema.clients.id, schema.projects.clientId)).where(condition),
    ]);
    return { data, meta: { page, pageSize, total: Number(count[0]?.total ?? 0) } };
  }

  async get(id: string) {
    const [project] = await db
      .select({
        id: schema.projects.id,
        name: schema.projects.name,
        status: schema.projects.status,
        budgetPaise: schema.projects.budgetPaise,
        startDate: schema.projects.startDate,
        endDate: schema.projects.endDate,
        createdAt: schema.projects.createdAt,
        updatedAt: schema.projects.updatedAt,
        clientId: schema.projects.clientId,
        clientName: schema.clients.name,
        clientStatus: schema.clients.status,
      })
      .from(schema.projects)
      .leftJoin(schema.clients, eq(schema.clients.id, schema.projects.clientId))
      .where(and(eq(schema.projects.id, id), isNull(schema.projects.deletedAt)))
      .limit(1);
    if (!project) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Project not found" } });
    const tasks = await db
      .select({
        id: schema.tasks.id,
        title: schema.tasks.title,
        status: schema.tasks.status,
        dueDate: schema.tasks.dueDate,
        assigneeId: schema.tasks.assigneeId,
        assigneeFirstName: schema.employees.firstName,
        assigneeLastName: schema.employees.lastName,
        assigneeStatus: schema.employees.status,
        createdAt: schema.tasks.createdAt,
        updatedAt: schema.tasks.updatedAt,
      })
      .from(schema.tasks)
      .leftJoin(schema.employees, eq(schema.employees.id, schema.tasks.assigneeId))
      .where(and(eq(schema.tasks.projectId, id), isNull(schema.tasks.deletedAt)))
      .orderBy(desc(schema.tasks.createdAt));
    const taskIds = tasks.map((task) => task.id);
    const [activity, taskActivity] = await Promise.all([
      db
        .select({ id: schema.auditLogs.id, action: schema.auditLogs.action, summary: schema.auditLogs.summary, before: schema.auditLogs.before, after: schema.auditLogs.after, createdAt: schema.auditLogs.createdAt, actorName: schema.users.name })
        .from(schema.auditLogs)
        .leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId))
        .where(and(eq(schema.auditLogs.module, "projects"), eq(schema.auditLogs.recordId, id)))
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(50),
      taskIds.length
        ? db
            .select({ id: schema.auditLogs.id, recordId: schema.auditLogs.recordId, action: schema.auditLogs.action, summary: schema.auditLogs.summary, before: schema.auditLogs.before, after: schema.auditLogs.after, createdAt: schema.auditLogs.createdAt, actorName: schema.users.name })
            .from(schema.auditLogs)
            .leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId))
            .where(and(eq(schema.auditLogs.module, "projects"), inArray(schema.auditLogs.recordId, taskIds)))
            .orderBy(desc(schema.auditLogs.createdAt))
            .limit(100)
        : Promise.resolve([]),
    ]);
    return { data: { ...project, tasks, activity, taskActivity } };
  }

  async create(input: CreateProjectInput, actorId: string) {
    return db.transaction(async (tx) => {
      if (input.clientId) await this.requireClient(tx, input.clientId);
      this.validateDates(input.startDate, input.endDate);
      const [project] = await tx.insert(schema.projects).values({
        clientId: input.clientId,
        name: input.name,
        status: input.status,
        budgetPaise: input.budgetPaise,
        startDate: dateValue(input.startDate),
        endDate: dateValue(input.endDate),
        createdBy: actorId,
      }).returning();
      await tx.insert(schema.auditLogs).values({ actorId, module: "projects", action: "create", recordId: project.id, summary: `Created project ${project.name}`, after: project });
      return { data: project };
    });
  }

  async update(id: string, input: UpdateProjectInput, actorId: string) {
    return db.transaction(async (tx) => {
      const before = await this.requireProject(tx, id);
      if (input.clientId) await this.requireClient(tx, input.clientId);
      this.validateDates(input.startDate ?? before.startDate, input.endDate ?? before.endDate);
      const [project] = await tx.update(schema.projects).set({
        ...input,
        startDate: dateValue(input.startDate),
        endDate: dateValue(input.endDate),
        updatedAt: new Date(),
      }).where(eq(schema.projects.id, id)).returning();
      await tx.insert(schema.auditLogs).values({ actorId, module: "projects", action: "update", recordId: id, summary: `Updated project ${project.name}`, before, after: project });
      return { data: project };
    });
  }

  async archiveProject(id: string, actorId: string) {
    return db.transaction(async (tx) => {
      const before = await this.requireProject(tx, id);
      await tx.update(schema.projects).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(schema.projects.id, id));
      await tx.insert(schema.auditLogs).values({ actorId, module: "projects", action: "delete", recordId: id, summary: `Archived project ${before.name}`, before });
      return { data: { id, deleted: true } };
    });
  }

  async listTasks(page: number, pageSize: number, search?: string, status?: string, projectId?: string, assigneeId?: string) {
    const condition = and(
      isNull(schema.tasks.deletedAt),
      isNull(schema.projects.deletedAt),
      status ? eq(schema.tasks.status, status) : undefined,
      projectId ? eq(schema.tasks.projectId, projectId) : undefined,
      assigneeId ? eq(schema.tasks.assigneeId, assigneeId) : undefined,
      search ? or(ilike(schema.tasks.title, `%${search}%`), ilike(schema.projects.name, `%${search}%`)) : undefined,
    );
    const [data, count] = await Promise.all([
      db.select({ id: schema.tasks.id, title: schema.tasks.title, status: schema.tasks.status, dueDate: schema.tasks.dueDate, projectId: schema.tasks.projectId, projectName: schema.projects.name, assigneeId: schema.tasks.assigneeId, assigneeFirstName: schema.employees.firstName, assigneeLastName: schema.employees.lastName })
        .from(schema.tasks).innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId)).leftJoin(schema.employees, eq(schema.employees.id, schema.tasks.assigneeId)).where(condition).orderBy(desc(schema.tasks.createdAt)).limit(pageSize).offset((page - 1) * pageSize),
      db.select({ total: sql<number>`count(*)` }).from(schema.tasks).innerJoin(schema.projects, eq(schema.projects.id, schema.tasks.projectId)).where(condition),
    ]);
    return { data, meta: { page, pageSize, total: Number(count[0]?.total ?? 0) } };
  }

  async createTask(input: CreateTaskInput, actorId: string) {
    return db.transaction(async (tx) => {
      await this.requireProject(tx, input.projectId);
      if (input.assigneeId) await this.requireEmployee(tx, input.assigneeId);
      const [task] = await tx.insert(schema.tasks).values({ projectId: input.projectId, assigneeId: input.assigneeId, title: input.title, status: input.status, dueDate: dateValue(input.dueDate), createdBy: actorId }).returning();
      await tx.insert(schema.auditLogs).values({ actorId, module: "projects", action: "create", recordId: task.id, summary: `Created task ${task.title}`, after: task });
      return { data: task };
    });
  }

  async updateTask(id: string, input: UpdateTaskInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx.select().from(schema.tasks).where(and(eq(schema.tasks.id, id), isNull(schema.tasks.deletedAt))).limit(1);
      if (!before) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Task not found" } });
      await this.requireProject(tx, input.projectId ?? before.projectId);
      if (input.assigneeId) await this.requireEmployee(tx, input.assigneeId);
      const [task] = await tx.update(schema.tasks).set({ ...input, dueDate: dateValue(input.dueDate), updatedAt: new Date() }).where(eq(schema.tasks.id, id)).returning();
      await tx.insert(schema.auditLogs).values({ actorId, module: "projects", action: "update", recordId: id, summary: `Updated task ${task.title}`, before, after: task });
      return { data: task };
    });
  }

  async archiveTask(id: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx.select().from(schema.tasks).where(and(eq(schema.tasks.id, id), isNull(schema.tasks.deletedAt))).limit(1);
      if (!before) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Task not found" } });
      await this.requireProject(tx, before.projectId);
      await tx.update(schema.tasks).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(schema.tasks.id, id));
      await tx.insert(schema.auditLogs).values({ actorId, module: "projects", action: "delete", recordId: id, summary: `Archived task ${before.title}`, before });
      return { data: { id, deleted: true } };
    });
  }
}
