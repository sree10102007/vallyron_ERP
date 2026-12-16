import { BadRequestException, Body, Controller, Get, Module, Param, Patch, Post, Req } from "@nestjs/common";
import { and, desc, eq, gte, ilike, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@vallyron/db";
import { RequirePermission } from "../../common/access.guard.js";
import { businessDaysInclusive, leaveDateRangeSchema, leaveDateSchema } from "./leave-rules.js";

type UserRequest = { userId: string };
function parse<T>(result: z.SafeParseReturnType<unknown, T>): T {
  if (!result.success) throw new BadRequestException(result.error.issues[0]?.message ?? "Invalid input");
  return result.data;
}
const date = leaveDateSchema;
const vendorInput = z.object({ name: z.string().trim().min(2).max(200), email: z.string().email().or(z.literal("")).optional(), gstin: z.string().max(15).optional(), address: z.string().max(2000).optional() });
const itemInput = z.object({ sku: z.string().trim().min(1).max(80), name: z.string().trim().min(2).max(200), quantity: z.coerce.number().int().min(0), unitCostPaise: z.coerce.number().int().min(0) });
const quoteInput = z.object({ clientId: z.string().uuid(), quoteNumber: z.string().trim().min(2).max(40), expiresAt: date.optional(), totalPaise: z.coerce.number().int().positive(), status: z.enum(["draft", "sent", "accepted", "declined"]).default("draft") });
const leaveInput = z.object({ leaveTypeId: z.string().uuid() }).and(leaveDateRangeSchema);
const statusInput = z.object({ status: z.enum(["approved", "rejected"]) });
const leaveTypeInput = z.object({
  name: z.string().trim().min(2).max(100),
  annualAllowance: z.coerce.number().int().min(0).max(260),
});
const leaveTypeUpdateInput = leaveTypeInput.partial().refine((value) => Object.keys(value).length > 0, "Provide a name or annual allowance");
const purchaseInput = z.object({ vendorId: z.string().uuid(), orderNumber: z.string().trim().min(2).max(40), totalPaise: z.coerce.number().int().positive() });

async function employeeFor(userId: string) {
  const [employee] = await db.select().from(schema.employees).where(and(eq(schema.employees.userId, userId), isNull(schema.employees.deletedAt))).limit(1);
  if (!employee) throw new BadRequestException("Your account is not linked to an employee record yet.");
  return employee;
}

@Controller("attendance")
class AttendanceController {
  @Get() @RequirePermission("attendance", "view")
  async list(@Req() req: UserRequest) {
    const data = await db.select({ id: schema.employeeAttendance.id, employeeId: schema.employeeAttendance.employeeId, employeeName: sql<string>`concat(${schema.employees.firstName}, ' ', ${schema.employees.lastName})`, workDate: schema.employeeAttendance.workDate, checkIn: schema.employeeAttendance.checkIn, checkOut: schema.employeeAttendance.checkOut, status: schema.employeeAttendance.status }).from(schema.employeeAttendance).innerJoin(schema.employees, eq(schema.employeeAttendance.employeeId, schema.employees.id)).where(isNull(schema.employeeAttendance.deletedAt)).orderBy(desc(schema.employeeAttendance.workDate)).limit(100);
    const employee = await employeeFor(req.userId);
    return { data, employeeId: employee.id, today: new Date().toISOString().slice(0, 10) };
  }
  @Post("check-in") @RequirePermission("attendance", "create")
  async checkIn(@Req() req: UserRequest) {
    const employee = await employeeFor(req.userId); const today = new Date().toISOString().slice(0, 10);
    const [row] = await db.insert(schema.employeeAttendance).values({ employeeId: employee.id, workDate: today, checkIn: new Date(), status: "present" }).onConflictDoUpdate({ target: [schema.employeeAttendance.employeeId, schema.employeeAttendance.workDate], set: { checkIn: sql`coalesce(${schema.employeeAttendance.checkIn}, now())`, status: "present", updatedAt: new Date() } }).returning();
    return { data: row };
  }
  @Post("check-out") @RequirePermission("attendance", "edit")
  async checkOut(@Req() req: UserRequest) {
    const employee = await employeeFor(req.userId); const today = new Date().toISOString().slice(0, 10);
    const [row] = await db.update(schema.employeeAttendance).set({ checkOut: new Date(), updatedAt: new Date() }).where(and(eq(schema.employeeAttendance.employeeId, employee.id), eq(schema.employeeAttendance.workDate, today))).returning();
    if (!row) throw new BadRequestException("Check in before checking out.");
    return { data: row };
  }
}

@Controller("leave-requests")
class LeaveController {
  @Get() @RequirePermission("attendance", "view")
  async list(@Req() req: UserRequest) {
    const employee = await employeeFor(req.userId);
    const year = new Date().getUTCFullYear();
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    const [types, requests, approved] = await Promise.all([
      db.select().from(schema.leaveTypes).where(isNull(schema.leaveTypes.deletedAt)).orderBy(schema.leaveTypes.name),
      db.select({ id: schema.leaveRequests.id, employeeId: schema.leaveRequests.employeeId, employeeName: sql<string>`concat(${schema.employees.firstName}, ' ', ${schema.employees.lastName})`, leaveTypeId: schema.leaveRequests.leaveTypeId, leaveType: schema.leaveTypes.name, startDate: schema.leaveRequests.startDate, endDate: schema.leaveRequests.endDate, status: schema.leaveRequests.status, createdAt: schema.leaveRequests.createdAt }).from(schema.leaveRequests).innerJoin(schema.employees, eq(schema.leaveRequests.employeeId, schema.employees.id)).innerJoin(schema.leaveTypes, eq(schema.leaveRequests.leaveTypeId, schema.leaveTypes.id)).where(isNull(schema.leaveRequests.deletedAt)).orderBy(desc(schema.leaveRequests.createdAt)).limit(100),
      db.select({ leaveTypeId: schema.leaveRequests.leaveTypeId, startDate: schema.leaveRequests.startDate, endDate: schema.leaveRequests.endDate })
        .from(schema.leaveRequests)
        .where(and(
          eq(schema.leaveRequests.employeeId, employee.id),
          eq(schema.leaveRequests.status, "approved"),
          lte(schema.leaveRequests.startDate, yearEnd),
          gte(schema.leaveRequests.endDate, yearStart),
          isNull(schema.leaveRequests.deletedAt),
        )),
    ]);
    const used = new Map<string, number>();
    for (const request of approved) {
      const start = request.startDate < yearStart ? yearStart : request.startDate;
      const end = request.endDate > yearEnd ? yearEnd : request.endDate;
      used.set(request.leaveTypeId, (used.get(request.leaveTypeId) ?? 0) + businessDaysInclusive(start, end));
    }
    const balances = types.map((type) => {
      const usedDays = used.get(type.id) ?? 0;
      return { leaveTypeId: type.id, name: type.name, allowance: type.annualAllowance, used: usedDays, remaining: Math.max(0, type.annualAllowance - usedDays) };
    });
    return { data: requests, types, balances, balanceYear: year };
  }
  @Post() @RequirePermission("attendance", "create")
  async create(@Body() body: unknown, @Req() req: UserRequest) {
    const input = parse(leaveInput.safeParse(body)); const employee = await employeeFor(req.userId);
    return db.transaction(async (tx) => {
      // Serialize requests per employee so two concurrent submissions cannot overlap.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${employee.id}))`);
      const [overlap] = await tx.select({ id: schema.leaveRequests.id })
        .from(schema.leaveRequests)
        .where(and(
          eq(schema.leaveRequests.employeeId, employee.id),
          inArray(schema.leaveRequests.status, ["pending", "approved"]),
          lte(schema.leaveRequests.startDate, input.endDate),
          gte(schema.leaveRequests.endDate, input.startDate),
          isNull(schema.leaveRequests.deletedAt),
        ))
        .limit(1);
      if (overlap) throw new BadRequestException("This request overlaps an existing pending or approved leave request.");
      const [row] = await tx.insert(schema.leaveRequests).values({ ...input, employeeId: employee.id }).returning();
      return { data: row };
    });
  }
  @Patch(":id") @RequirePermission("attendance", "edit")
  async update(@Param("id") id: string, @Body() body: unknown, @Req() req: UserRequest) {
    const input = parse(statusInput.safeParse(body));
    return db.transaction(async (tx) => {
      const [row] = await tx.update(schema.leaveRequests)
        .set({ status: input.status, approverId: req.userId, updatedAt: new Date() })
        .where(and(
          eq(schema.leaveRequests.id, id),
          eq(schema.leaveRequests.status, "pending"),
          isNull(schema.leaveRequests.deletedAt),
        ))
        .returning();
      if (!row) throw new BadRequestException("Pending leave request not found.");
      const [employee] = await tx.select({ userId: schema.employees.userId })
        .from(schema.employees)
        .where(eq(schema.employees.id, row.employeeId))
        .limit(1);
      if (employee?.userId) {
        const decision = input.status === "approved" ? "approved" : "declined";
        await tx.insert(schema.workNotifications).values({
          recipientId: employee.userId,
          actorId: req.userId,
          kind: "leave_decision",
          title: `Leave request ${decision}`,
          body: `Your leave request from ${row.startDate} to ${row.endDate} was ${decision}.`,
          href: "/attendance",
        });
      }
      return { data: row };
    });
  }
}

@Controller("leave-types")
class LeaveTypesController {
  @Post() @RequirePermission("settings", "edit")
  async create(@Body() body: unknown, @Req() req: UserRequest) {
    const input = parse(leaveTypeInput.safeParse(body));
    const [duplicate] = await db.select({ id: schema.leaveTypes.id })
      .from(schema.leaveTypes)
      .where(and(ilike(schema.leaveTypes.name, input.name), isNull(schema.leaveTypes.deletedAt)))
      .limit(1);
    if (duplicate) throw new BadRequestException("A leave type with that name already exists.");
    return db.transaction(async (tx) => {
      const [row] = await tx.insert(schema.leaveTypes).values(input).returning();
      await tx.insert(schema.auditLogs).values({
        actorId: req.userId, module: "attendance", action: "create", recordId: row!.id,
        summary: `Created leave type ${row!.name}`, after: row!,
      });
      return { data: row };
    });
  }

  @Patch(":id") @RequirePermission("settings", "edit")
  async update(@Param("id") id: string, @Body() body: unknown, @Req() req: UserRequest) {
    const input = parse(leaveTypeUpdateInput.safeParse(body));
    const [before] = await db.select().from(schema.leaveTypes)
      .where(and(eq(schema.leaveTypes.id, id), isNull(schema.leaveTypes.deletedAt))).limit(1);
    if (!before) throw new BadRequestException("Leave type not found.");
    if (input.name) {
      const [duplicate] = await db.select({ id: schema.leaveTypes.id }).from(schema.leaveTypes)
        .where(and(ilike(schema.leaveTypes.name, input.name), ne(schema.leaveTypes.id, id), isNull(schema.leaveTypes.deletedAt))).limit(1);
      if (duplicate) throw new BadRequestException("A leave type with that name already exists.");
    }
    return db.transaction(async (tx) => {
      const [row] = await tx.update(schema.leaveTypes).set({ ...input, updatedAt: new Date() })
        .where(and(eq(schema.leaveTypes.id, id), isNull(schema.leaveTypes.deletedAt))).returning();
      await tx.insert(schema.auditLogs).values({
        actorId: req.userId, module: "attendance", action: "edit", recordId: id,
        summary: `Updated leave type ${row!.name}`, before, after: row!,
      });
      return { data: row };
    });
  }
}

@Controller("payroll")
class PayrollController {
  @Get() @RequirePermission("payroll", "view")
  async list() {
    const data = await db.select({ id: schema.salaryRecords.id, employeeId: schema.salaryRecords.employeeId, employeeCode: schema.employees.employeeCode, employeeName: sql<string>`concat(${schema.employees.firstName}, ' ', ${schema.employees.lastName})`, amountPaise: schema.salaryRecords.amountPaise, payFrequency: schema.salaryRecords.payFrequency, effectiveFrom: schema.salaryRecords.effectiveFrom, effectiveTo: schema.salaryRecords.effectiveTo }).from(schema.salaryRecords).innerJoin(schema.employees, eq(schema.salaryRecords.employeeId, schema.employees.id)).where(isNull(schema.salaryRecords.deletedAt)).orderBy(desc(schema.salaryRecords.effectiveFrom)).limit(200);
    return { data };
  }
}

@Controller("vendors")
class VendorsController {
  @Get() @RequirePermission("vendors", "view") async list() { return { data: await db.select().from(schema.vendors).where(isNull(schema.vendors.deletedAt)).orderBy(schema.vendors.name) }; }
  @Post() @RequirePermission("vendors", "create") async create(@Body() body: unknown) { const input = parse(vendorInput.safeParse(body)); const [row] = await db.insert(schema.vendors).values(input).returning(); return { data: row }; }
}

@Controller("purchase-orders")
class PurchaseOrdersController {
  @Get() @RequirePermission("vendors", "view") async list() { const data = await db.select({ id: schema.purchaseOrders.id, vendorId: schema.purchaseOrders.vendorId, vendorName: schema.vendors.name, orderNumber: schema.purchaseOrders.orderNumber, totalPaise: schema.purchaseOrders.totalPaise, status: schema.purchaseOrders.status, createdAt: schema.purchaseOrders.createdAt }).from(schema.purchaseOrders).innerJoin(schema.vendors, eq(schema.purchaseOrders.vendorId, schema.vendors.id)).where(isNull(schema.purchaseOrders.deletedAt)).orderBy(desc(schema.purchaseOrders.createdAt)); return { data }; }
  @Post() @RequirePermission("vendors", "create") async create(@Body() body: unknown) { const input = parse(purchaseInput.safeParse(body)); const [row] = await db.insert(schema.purchaseOrders).values({ ...input, status: "draft" }).returning(); return { data: row }; }
}

@Controller("inventory")
class InventoryController {
  @Get() @RequirePermission("inventory", "view") async list() { return { data: await db.select().from(schema.inventoryItems).where(isNull(schema.inventoryItems.deletedAt)).orderBy(schema.inventoryItems.name) }; }
  @Post() @RequirePermission("inventory", "create") async create(@Body() body: unknown) { const input = parse(itemInput.safeParse(body)); const [row] = await db.insert(schema.inventoryItems).values(input).returning(); return { data: row }; }
  @Patch(":id/quantity") @RequirePermission("inventory", "edit") async adjust(@Param("id") id: string, @Body() body: unknown) { const input = parse(z.object({ quantity: z.coerce.number().int().min(0) }).safeParse(body)); const [row] = await db.update(schema.inventoryItems).set({ quantity: input.quantity, updatedAt: new Date() }).where(eq(schema.inventoryItems.id, id)).returning(); if (!row) throw new BadRequestException("Inventory item not found."); return { data: row }; }
}

@Controller("quotations")
class QuotationsController {
  @Get() @RequirePermission("quotations", "view") async list() { const data = await db.select({ id: schema.quotations.id, clientId: schema.quotations.clientId, clientName: schema.clients.name, quoteNumber: schema.quotations.quoteNumber, expiresAt: schema.quotations.expiresAt, totalPaise: schema.quotations.totalPaise, status: schema.quotations.status, createdAt: schema.quotations.createdAt }).from(schema.quotations).innerJoin(schema.clients, eq(schema.quotations.clientId, schema.clients.id)).where(isNull(schema.quotations.deletedAt)).orderBy(desc(schema.quotations.createdAt)); return { data }; }
  @Post() @RequirePermission("quotations", "create") async create(@Body() body: unknown) { const input = parse(quoteInput.safeParse(body)); const [row] = await db.insert(schema.quotations).values(input).returning(); return { data: row }; }
}

@Controller("reports")
class ReportsController {
  @Get() @RequirePermission("reports", "view")
  async summary() {
    const [projects, tasks, clients, openInvoices, expenses, calls] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(schema.projects).where(isNull(schema.projects.deletedAt)),
      db.select({ open: sql<number>`count(*) filter (where ${schema.tasks.status} <> 'done')::int`, done: sql<number>`count(*) filter (where ${schema.tasks.status} = 'done')::int` }).from(schema.tasks).where(isNull(schema.tasks.deletedAt)),
      db.select({ count: sql<number>`count(*)::int` }).from(schema.clients).where(isNull(schema.clients.deletedAt)),
      db.select({ count: sql<number>`count(*)::int`, amountPaise: sql<number>`coalesce(sum(${schema.invoices.totalPaise} - ${schema.invoices.paidPaise}),0)::int` }).from(schema.invoices).where(and(isNull(schema.invoices.deletedAt), sql`${schema.invoices.status} not in ('paid','void')`)),
      db.select({ amountPaise: sql<number>`coalesce(sum(${schema.expenses.amountPaise}),0)::int` }).from(schema.expenses).where(isNull(schema.expenses.deletedAt)),
      db.select({ count: sql<number>`count(*)::int` }).from(schema.marketingActivities).where(and(gte(schema.marketingActivities.contactedAt, sql`now() - interval '30 days'`), eq(schema.marketingActivities.type, "call"))),
    ]);
    return { data: { projects: projects[0]?.count ?? 0, openTasks: tasks[0]?.open ?? 0, completedTasks: tasks[0]?.done ?? 0, clients: clients[0]?.count ?? 0, openInvoices: openInvoices[0]?.count ?? 0, receivablesPaise: openInvoices[0]?.amountPaise ?? 0, expensesPaise: expenses[0]?.amountPaise ?? 0, callsLast30Days: calls[0]?.count ?? 0 } };
  }
}

@Controller("notifications")
class NotificationsController {
  @Get() async list(@Req() req: UserRequest) { const data = await db.select().from(schema.workNotifications).where(eq(schema.workNotifications.recipientId, req.userId)).orderBy(desc(schema.workNotifications.createdAt)).limit(100); return { data, unreadCount: data.filter((x) => !x.readAt).length }; }
  @Patch("read") async markRead(@Req() req: UserRequest) { await db.update(schema.workNotifications).set({ readAt: new Date() }).where(and(eq(schema.workNotifications.recipientId, req.userId), isNull(schema.workNotifications.readAt))); return { data: { success: true } }; }
}

@Module({ controllers: [AttendanceController, LeaveController, LeaveTypesController, PayrollController, VendorsController, PurchaseOrdersController, InventoryController, QuotationsController, ReportsController, NotificationsController] })
export class Phase2Module {}
