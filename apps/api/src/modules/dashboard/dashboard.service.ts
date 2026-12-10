import { Injectable } from "@nestjs/common";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, schema } from "@vallyron/db";

@Injectable()
export class DashboardService {
  async overview(from: Date, to: Date) {
    const interval = Math.max(86_400_000, to.getTime() - from.getTime() + 86_400_000);
    const priorTo = new Date(from.getTime() - 86_400_000);
    const priorFrom = new Date(priorTo.getTime() - interval + 86_400_000);
    const start = from.toISOString().slice(0, 10);
    const end = to.toISOString().slice(0, 10);
    const oldStart = priorFrom.toISOString().slice(0, 10);
    const oldEnd = priorTo.toISOString().slice(0, 10);
    const [
      incomeRows,
      expenseRows,
      clientRows,
      employeeRows,
      priorIncome,
      priorExpense,
      priorReceivables,
      currentReceivables,
      currentClients,
      oldClients,
      currentHires,
      oldHires,
      topClients,
      expenseBreakdown,
      recentActivity,
      upcomingDue,
    ] = await Promise.all([
      db
        .select({ date: schema.invoices.issueDate, total: schema.invoices.totalPaise })
        .from(schema.invoices)
        .where(
          and(
            sql`${schema.invoices.status} not in ('draft','void')`,
            gte(schema.invoices.issueDate, from.toISOString().slice(0, 10)),
            lte(schema.invoices.issueDate, to.toISOString().slice(0, 10)),
            sql`${schema.invoices.deletedAt} is null`,
          ),
        ),
      db
        .select({ date: schema.expenses.incurredAt, total: schema.expenses.amountPaise })
        .from(schema.expenses)
        .where(
          and(
            sql`${schema.expenses.status} in ('approved','paid')`,
            gte(schema.expenses.incurredAt, from.toISOString().slice(0, 10)),
            lte(schema.expenses.incurredAt, to.toISOString().slice(0, 10)),
            sql`${schema.expenses.deletedAt} is null`,
          ),
        ),
      db
        .select({ count: sql<number>`count(*)` })
        .from(schema.clients)
        .where(and(sql`${schema.clients.status} = 'active'`, sql`${schema.clients.deletedAt} is null`)),
      db
        .select({ count: sql<number>`count(*)` })
        .from(schema.employees)
        .where(and(sql`${schema.employees.status} = 'active'`, sql`${schema.employees.deletedAt} is null`)),
      db
        .select({ total: sql<number>`coalesce(sum(${schema.invoices.totalPaise}),0)` })
        .from(schema.invoices)
        .where(
          and(
            sql`${schema.invoices.status} not in ('draft','void')`,
            gte(schema.invoices.issueDate, oldStart),
            lte(schema.invoices.issueDate, oldEnd),
            sql`${schema.invoices.deletedAt} is null`,
          ),
        ),
      db
        .select({ total: sql<number>`coalesce(sum(${schema.expenses.amountPaise}),0)` })
        .from(schema.expenses)
        .where(
          and(
            sql`${schema.expenses.status} in ('approved','paid')`,
            gte(schema.expenses.incurredAt, oldStart),
            lte(schema.expenses.incurredAt, oldEnd),
            sql`${schema.expenses.deletedAt} is null`,
          ),
        ),
      db
        .select({
          total: sql<number>`coalesce(sum(${schema.invoices.totalPaise} - ${schema.invoices.paidPaise}),0)`,
        })
        .from(schema.invoices)
        .where(
          and(
            gte(schema.invoices.dueDate, oldStart),
            lte(schema.invoices.dueDate, oldEnd),
            sql`${schema.invoices.status} not in ('draft','void','paid')`,
            sql`${schema.invoices.deletedAt} is null`,
          ),
        ),
      db
        .select({
          total: sql<number>`coalesce(sum(${schema.invoices.totalPaise} - ${schema.invoices.paidPaise}),0)`,
        })
        .from(schema.invoices)
        .where(
          and(
            gte(schema.invoices.dueDate, start),
            lte(schema.invoices.dueDate, end),
            sql`${schema.invoices.status} not in ('draft','void','paid')`,
            sql`${schema.invoices.deletedAt} is null`,
          ),
        ),
      db
        .select({ count: sql<number>`count(*)` })
        .from(schema.clients)
        .where(
          and(
            eq(schema.clients.status, "active"),
            gte(schema.clients.createdAt, new Date(`${start}T00:00:00.000Z`)),
            lte(schema.clients.createdAt, new Date(`${end}T23:59:59.999Z`)),
            sql`${schema.clients.deletedAt} is null`,
          ),
        ),
      db
        .select({ count: sql<number>`count(*)` })
        .from(schema.clients)
        .where(
          and(
            eq(schema.clients.status, "active"),
            gte(schema.clients.createdAt, new Date(`${oldStart}T00:00:00.000Z`)),
            lte(schema.clients.createdAt, new Date(`${oldEnd}T23:59:59.999Z`)),
            sql`${schema.clients.deletedAt} is null`,
          ),
        ),
      db
        .select({ count: sql<number>`count(*)` })
        .from(schema.employees)
        .where(
          and(
            gte(schema.employees.createdAt, new Date(`${start}T00:00:00.000Z`)),
            lte(schema.employees.createdAt, new Date(`${end}T23:59:59.999Z`)),
            sql`${schema.employees.deletedAt} is null`,
          ),
        ),
      db
        .select({ count: sql<number>`count(*)` })
        .from(schema.employees)
        .where(
          and(
            gte(schema.employees.createdAt, new Date(`${oldStart}T00:00:00.000Z`)),
            lte(schema.employees.createdAt, new Date(`${oldEnd}T23:59:59.999Z`)),
            sql`${schema.employees.deletedAt} is null`,
          ),
        ),
      db
        .select({
          clientId: schema.clients.id,
          name: schema.clients.name,
          totalPaise: sql<number>`sum(${schema.invoices.totalPaise})`,
        })
        .from(schema.invoices)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.invoices.clientId))
        .where(
          and(
            sql`${schema.invoices.status} not in ('draft','void')`,
            gte(schema.invoices.issueDate, start),
            lte(schema.invoices.issueDate, end),
            sql`${schema.invoices.deletedAt} is null`,
            sql`${schema.clients.deletedAt} is null`,
          ),
        )
        .groupBy(schema.clients.id)
        .orderBy(desc(sql`sum(${schema.invoices.totalPaise})`))
        .limit(5),
      db
        .select({
          categoryId: schema.expenseCategories.id,
          name: schema.expenseCategories.name,
          totalPaise: sql<number>`sum(${schema.expenses.amountPaise})`,
        })
        .from(schema.expenses)
        .innerJoin(schema.expenseCategories, eq(schema.expenseCategories.id, schema.expenses.categoryId))
        .where(
          and(
            sql`${schema.expenses.status} in ('approved','paid')`,
            gte(schema.expenses.incurredAt, start),
            lte(schema.expenses.incurredAt, end),
            sql`${schema.expenses.deletedAt} is null`,
          ),
        )
        .groupBy(schema.expenseCategories.id)
        .orderBy(desc(sql`sum(${schema.expenses.amountPaise})`)),
      db
        .select({
          id: schema.auditLogs.id,
          actorName: schema.users.name,
          summary: schema.auditLogs.summary,
          module: schema.auditLogs.module,
          action: schema.auditLogs.action,
          createdAt: schema.auditLogs.createdAt,
        })
        .from(schema.auditLogs)
        .leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId))
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(6),
      db
        .select({
          id: schema.invoices.id,
          invoiceNumber: schema.invoices.invoiceNumber,
          clientName: schema.clients.name,
          dueDate: schema.invoices.dueDate,
          totalPaise: schema.invoices.totalPaise,
          paidPaise: schema.invoices.paidPaise,
          status: schema.invoices.status,
        })
        .from(schema.invoices)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.invoices.clientId))
        .where(
          and(
            gte(schema.invoices.dueDate, new Date().toISOString().slice(0, 10)),
            lte(schema.invoices.dueDate, new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)),
            sql`${schema.invoices.status} not in ('draft','void','paid')`,
            sql`${schema.invoices.deletedAt} is null`,
          ),
        )
        .orderBy(asc(schema.invoices.dueDate))
        .limit(8),
    ]);
    const income = incomeRows.reduce((sum, row) => sum + row.total, 0);
    const expenses = expenseRows.reduce((sum, row) => sum + row.total, 0);
    const oldIncome = Number(priorIncome[0]?.total ?? 0);
    const oldExpense = Number(priorExpense[0]?.total ?? 0);
    const oldReceivables = Number(priorReceivables[0]?.total ?? 0);
    const periodReceivables = Number(currentReceivables[0]?.total ?? 0);
    const percentChange = (current: number, previous: number) =>
      previous === 0 ? (current === 0 ? 0 : 100) : Math.round(((current - previous) / previous) * 1000) / 10;
    const monthMap = new Map<string, { month: string; income: number; expense: number }>();
    for (const row of incomeRows) {
      const month = String(row.date).slice(0, 7);
      const item = monthMap.get(month) ?? { month, income: 0, expense: 0 };
      item.income += row.total;
      monthMap.set(month, item);
    }
    for (const row of expenseRows) {
      const month = String(row.date).slice(0, 7);
      const item = monthMap.get(month) ?? { month, income: 0, expense: 0 };
      item.expense += row.total;
      monthMap.set(month, item);
    }
    const outstanding = await db
      .select({
        total: sql<number>`coalesce(sum(${schema.invoices.totalPaise} - ${schema.invoices.paidPaise}),0)`,
      })
      .from(schema.invoices)
      .where(
        and(
          sql`${schema.invoices.status} not in ('draft','void','paid')`,
          sql`${schema.invoices.deletedAt} is null`,
        ),
      );
    return {
      data: {
        revenuePaise: income,
        expensesPaise: expenses,
        netProfitPaise: income - expenses,
        profitMarginBps: income === 0 ? 0 : Math.round(((income - expenses) * 10000) / income),
        profitMarginChangePp:
          (income === 0 ? 0 : ((income - expenses) * 100) / income) -
          (oldIncome === 0 ? 0 : ((oldIncome - oldExpense) * 100) / oldIncome),
        receivableChangePct: percentChange(periodReceivables, oldReceivables),
        outstandingPaise: Number(outstanding[0]?.total ?? 0),
        activeClients: Number(clientRows[0]?.count ?? 0),
        headcount: Number(employeeRows[0]?.count ?? 0),
        revenueChangePct: percentChange(income, oldIncome),
        expenseChangePct: percentChange(expenses, oldExpense),
        profitChangePct: percentChange(income - expenses, oldIncome - oldExpense),
        clientChangePct: percentChange(
          Number(currentClients[0]?.count ?? 0),
          Number(oldClients[0]?.count ?? 0),
        ),
        headcountChangePct: percentChange(
          Number(currentHires[0]?.count ?? 0),
          Number(oldHires[0]?.count ?? 0),
        ),
        monthly: [...monthMap.values()]
          .sort((a, b) => a.month.localeCompare(b.month))
          .map((row) => ({ ...row, profit: row.income - row.expense })),
        topClients: topClients.map((row) => ({ name: row.name, totalPaise: Number(row.totalPaise) })),
        expenseBreakdown: expenseBreakdown.map((row) => ({
          name: row.name,
          totalPaise: Number(row.totalPaise),
        })),
        recentActivity,
        upcomingDue: upcomingDue.map((row) => ({
          ...row,
          balancePaise: row.totalPaise - row.paidPaise,
          status: row.dueDate < new Date().toISOString().slice(0, 10) ? "overdue" : row.status,
        })),
      },
    };
  }
}
