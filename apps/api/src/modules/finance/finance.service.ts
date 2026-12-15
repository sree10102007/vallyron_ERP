import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { db, schema } from "@vallyron/db";
import type { CreateExpenseInput, CreateInvoiceInput, CreatePaymentInput, UpdateExpenseInput, UpdateInvoiceInput } from "@vallyron/shared";
const day = (value: Date | string) => (typeof value === "string" ? value : value.toISOString().slice(0, 10));

@Injectable()
export class FinanceService {
  async listInvoices(page: number, pageSize: number, search?: string) {
    const condition = and(
      isNull(schema.invoices.deletedAt),
      search ? ilike(schema.invoices.invoiceNumber, `%${search}%`) : undefined,
    );
    const [data, count] = await Promise.all([
      db
        .select({
          id: schema.invoices.id,
          invoiceNumber: schema.invoices.invoiceNumber,
          clientId: schema.invoices.clientId,
          clientName: schema.clients.name,
          issueDate: schema.invoices.issueDate,
          dueDate: schema.invoices.dueDate,
          status: schema.invoices.status,
          totalPaise: schema.invoices.totalPaise,
          paidPaise: schema.invoices.paidPaise,
        })
        .from(schema.invoices)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.invoices.clientId))
        .where(condition)
        .orderBy(desc(schema.invoices.issueDate))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ total: sql<number>`count(*)` })
        .from(schema.invoices)
        .where(condition),
    ]);
    return { data, meta: { page, pageSize, total: Number(count[0]?.total ?? 0) } };
  }
  async getInvoice(id: string) {
    const [invoice] = await db
      .select({ ...schema.invoices, clientName: schema.clients.name, clientEmail: schema.clients.email, clientBillingAddress: schema.clients.billingAddress, clientGstin: schema.clients.gstin })
      .from(schema.invoices)
      .innerJoin(schema.clients, eq(schema.clients.id, schema.invoices.clientId))
      .where(and(eq(schema.invoices.id, id), isNull(schema.invoices.deletedAt)))
      .limit(1);
    if (!invoice) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Invoice not found" } });
    const [lines, taxes, allocations, audit] = await Promise.all([
      db.select().from(schema.invoiceLineItems).where(eq(schema.invoiceLineItems.invoiceId, id)),
      db.select().from(schema.invoiceTaxes).where(eq(schema.invoiceTaxes.invoiceId, id)),
      db.select({ id: schema.paymentAllocations.id, paymentId: schema.paymentAllocations.paymentId, amountPaise: schema.paymentAllocations.amountPaise, createdAt: schema.paymentAllocations.createdAt, receivedAt: schema.payments.receivedAt, method: schema.payments.method, reference: schema.payments.reference }).from(schema.paymentAllocations).innerJoin(schema.payments, eq(schema.payments.id, schema.paymentAllocations.paymentId)).where(and(eq(schema.paymentAllocations.invoiceId, id), isNull(schema.payments.deletedAt))),
      db.select({ id: schema.auditLogs.id, action: schema.auditLogs.action, summary: schema.auditLogs.summary, createdAt: schema.auditLogs.createdAt, actorName: schema.users.name }).from(schema.auditLogs).leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId)).where(and(eq(schema.auditLogs.module, "invoices"), eq(schema.auditLogs.recordId, id))).orderBy(desc(schema.auditLogs.createdAt)),
    ]);
    return { data: { ...invoice, lines, taxes, allocations, audit } };
  }
  async createInvoice(input: CreateInvoiceInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [client] = await tx
        .select({ id: schema.clients.id })
        .from(schema.clients)
        .where(
          and(
            eq(schema.clients.id, input.clientId),
            eq(schema.clients.status, "active"),
            isNull(schema.clients.deletedAt),
          ),
        )
        .limit(1);
      if (!client)
        throw new BadRequestException({
          error: { code: "INVALID_CLIENT", message: "Choose an active client" },
        });
      const [company] = await tx
        .select({ gstin: schema.companySettings.gstin })
        .from(schema.companySettings)
        .limit(1);
      const localState = company?.gstin?.slice(0, 2);
      const baseRows = input.lines.map((line, index) => ({
        line,
        index,
        quantityMilli: Math.round(line.quantity * 1000),
        base: Math.max(
          0,
          Math.round((line.unitPricePaise * Math.round(line.quantity * 1000)) / 1000) - line.discountPaise,
        ),
      }));
      const subtotal = baseRows.reduce((s, row) => s + row.base, 0);
      if (input.discountPaise > subtotal)
        throw new BadRequestException({
          error: { code: "INVALID_DISCOUNT", message: "Invoice discount can’t exceed the subtotal" },
        });
      const invoiceDiscounts = baseRows.map((row, index) =>
        index === baseRows.length - 1
          ? input.discountPaise -
            baseRows
              .slice(0, index)
              .reduce((sum, x) => sum + Math.round((input.discountPaise * x.base) / (subtotal || 1)), 0)
          : Math.round((input.discountPaise * row.base) / (subtotal || 1)),
      );
      const computed = baseRows.map((row, index) => {
        const taxable = row.base - invoiceDiscounts[index]!;
        const tax = Math.round((taxable * row.line.taxRateBps) / 10000);
        return { ...row, taxable, tax, total: taxable + tax };
      });
      const taxTotal = computed.reduce((s, row) => s + row.tax, 0);
      const total = computed.reduce((s, row) => s + row.total, 0);
      const number = `VLY-${day(input.issueDate).slice(2, 4)}${day(input.issueDate).slice(5, 7)}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const [invoice] = await tx
        .insert(schema.invoices)
        .values({
          invoiceNumber: number,
          clientId: input.clientId,
          issueDate: day(input.issueDate),
          dueDate: day(input.dueDate),
          status: "draft",
          placeOfSupply: input.placeOfSupply,
          subtotalPaise: subtotal,
          discountPaise: input.discountPaise,
          taxPaise: taxTotal,
          totalPaise: total,
          paidPaise: 0,
          createdBy: actorId,
        })
        .returning();
      for (const [index, row] of computed.entries()) {
        const [line] = await tx
          .insert(schema.invoiceLineItems)
          .values({
            invoiceId: invoice.id,
            description: row.line.description,
            quantityMilli: row.quantityMilli,
            unitPricePaise: row.line.unitPricePaise,
            discountPaise: row.line.discountPaise + invoiceDiscounts[index]!,
            taxRateBps: row.line.taxRateBps,
            lineTotalPaise: row.total,
            sortOrder: index,
            createdBy: actorId,
          })
          .returning();
        if (localState === input.placeOfSupply) {
          const halfRate = Math.floor(row.line.taxRateBps / 2);
          const half = Math.floor(row.tax / 2);
          await tx.insert(schema.invoiceTaxes).values([
            {
              invoiceId: invoice.id,
              lineItemId: line.id,
              component: "CGST",
              rateBps: halfRate,
              amountPaise: half,
              createdBy: actorId,
            },
            {
              invoiceId: invoice.id,
              lineItemId: line.id,
              component: "SGST",
              rateBps: row.line.taxRateBps - halfRate,
              amountPaise: row.tax - half,
              createdBy: actorId,
            },
          ]);
        } else
          await tx.insert(schema.invoiceTaxes).values({
            invoiceId: invoice.id,
            lineItemId: line.id,
            component: "IGST",
            rateBps: row.line.taxRateBps,
            amountPaise: row.tax,
            createdBy: actorId,
          });
      }
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "invoices",
        action: "create",
        recordId: invoice.id,
        summary: `Created draft invoice ${invoice.invoiceNumber}`,
        after: invoice,
      });
      return { data: invoice };
    });
  }
  async sendInvoice(id: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.invoices)
        .where(and(eq(schema.invoices.id, id), isNull(schema.invoices.deletedAt)))
        .limit(1);
      if (!before)
        throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Invoice not found" } });
      if (before.status !== "draft")
        throw new BadRequestException({
          error: { code: "INVALID_STATUS", message: "Only draft invoices can be issued" },
        });
      const [invoice] = await tx
        .update(schema.invoices)
        .set({ status: "sent", issuedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(schema.invoices.id, id), isNull(schema.invoices.deletedAt), eq(schema.invoices.status, "draft")))
        .returning();
      if (!invoice)
        throw new BadRequestException({
          error: { code: "INVALID_STATUS", message: "Only draft invoices can be issued" },
        });
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "invoices",
        action: "edit",
        recordId: id,
        summary: `Issued invoice ${invoice.invoiceNumber}`,
        before,
        after: invoice,
      });
      return { data: invoice };
    });
  }
  async updateDraftInvoice(id: string, input: UpdateInvoiceInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx.select().from(schema.invoices).where(and(eq(schema.invoices.id, id), isNull(schema.invoices.deletedAt))).limit(1);
      if (!before) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Invoice not found" } });
      if (before.status !== "draft" || before.paidPaise !== 0) throw new BadRequestException({ error: { code: "INVALID_STATUS", message: "Only an unpaid draft invoice can be edited" } });
      const [client] = await tx.select({ id: schema.clients.id }).from(schema.clients).where(and(eq(schema.clients.id, input.clientId), eq(schema.clients.status, "active"), isNull(schema.clients.deletedAt))).limit(1);
      if (!client) throw new BadRequestException({ error: { code: "INVALID_CLIENT", message: "Choose an active client" } });
      const [company] = await tx.select({ gstin: schema.companySettings.gstin }).from(schema.companySettings).limit(1);
      const rows = input.lines.map((line, index) => ({ line, index, quantityMilli: Math.round(line.quantity * 1000), base: Math.max(0, Math.round((line.unitPricePaise * Math.round(line.quantity * 1000)) / 1000) - line.discountPaise) }));
      const subtotal = rows.reduce((sum, row) => sum + row.base, 0);
      if (input.discountPaise > subtotal) throw new BadRequestException({ error: { code: "INVALID_DISCOUNT", message: "Invoice discount can’t exceed the subtotal" } });
      let allocatedDiscount = 0;
      const computed = rows.map((row, index) => {
        const invoiceDiscount = index === rows.length - 1 ? input.discountPaise - allocatedDiscount : Math.round((input.discountPaise * row.base) / (subtotal || 1));
        allocatedDiscount += invoiceDiscount;
        const taxable = row.base - invoiceDiscount;
        const tax = Math.round((taxable * row.line.taxRateBps) / 10000);
        return { ...row, invoiceDiscount, tax, total: taxable + tax };
      });
      await tx.delete(schema.invoiceTaxes).where(eq(schema.invoiceTaxes.invoiceId, id));
      await tx.delete(schema.invoiceLineItems).where(eq(schema.invoiceLineItems.invoiceId, id));
      const [invoice] = await tx.update(schema.invoices).set({ clientId: input.clientId, issueDate: day(input.issueDate), dueDate: day(input.dueDate), placeOfSupply: input.placeOfSupply, subtotalPaise: subtotal, discountPaise: input.discountPaise, taxPaise: computed.reduce((sum, row) => sum + row.tax, 0), totalPaise: computed.reduce((sum, row) => sum + row.total, 0), updatedAt: new Date() }).where(and(eq(schema.invoices.id, id), eq(schema.invoices.status, "draft"), eq(schema.invoices.paidPaise, 0), isNull(schema.invoices.deletedAt))).returning();
      if (!invoice) throw new BadRequestException({ error: { code: "INVALID_STATUS", message: "Only an unpaid draft invoice can be edited" } });
      for (const row of computed) {
        const [line] = await tx.insert(schema.invoiceLineItems).values({ invoiceId: id, description: row.line.description, quantityMilli: row.quantityMilli, unitPricePaise: row.line.unitPricePaise, discountPaise: row.line.discountPaise + row.invoiceDiscount, taxRateBps: row.line.taxRateBps, lineTotalPaise: row.total, sortOrder: row.index, createdBy: actorId }).returning();
        if (company?.gstin?.slice(0, 2) === input.placeOfSupply) {
          const halfRate = Math.floor(row.line.taxRateBps / 2), halfTax = Math.floor(row.tax / 2);
          await tx.insert(schema.invoiceTaxes).values([{ invoiceId: id, lineItemId: line.id, component: "CGST", rateBps: halfRate, amountPaise: halfTax, createdBy: actorId }, { invoiceId: id, lineItemId: line.id, component: "SGST", rateBps: row.line.taxRateBps - halfRate, amountPaise: row.tax - halfTax, createdBy: actorId }]);
        } else await tx.insert(schema.invoiceTaxes).values({ invoiceId: id, lineItemId: line.id, component: "IGST", rateBps: row.line.taxRateBps, amountPaise: row.tax, createdBy: actorId });
      }
      await tx.insert(schema.auditLogs).values({ actorId, module: "invoices", action: "edit", recordId: id, summary: `Updated draft invoice ${invoice.invoiceNumber}`, before, after: invoice });
      return { data: invoice };
    });
  }
  async voidInvoice(id: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.invoices)
        .where(and(eq(schema.invoices.id, id), isNull(schema.invoices.deletedAt)))
        .limit(1);
      if (!before)
        throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Invoice not found" } });
      if (before.paidPaise > 0)
        throw new BadRequestException({
          error: { code: "PAYMENTS_EXIST", message: "An invoice with payments can’t be voided" },
        });
      const [invoice] = await tx
        .update(schema.invoices)
        .set({ status: "void", updatedAt: new Date() })
        .where(
          and(
            eq(schema.invoices.id, id),
            isNull(schema.invoices.deletedAt),
            eq(schema.invoices.paidPaise, 0),
            sql`${schema.invoices.status} <> 'void'::invoice_status`,
          ),
        )
        .returning();
      if (!invoice)
        throw new BadRequestException({
          error: { code: "PAYMENTS_EXIST", message: "An invoice cannot be voided after a payment is allocated" },
        });
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "invoices",
        action: "delete",
        recordId: id,
        summary: `Voided invoice ${invoice.invoiceNumber}`,
        before,
        after: invoice,
      });
      return { data: invoice };
    });
  }
  async listPayments(page: number, pageSize: number, search?: string) {
    const condition = and(
      isNull(schema.payments.deletedAt),
      search
        ? or(
            ilike(schema.clients.name, `%${search}%`),
            ilike(schema.payments.reference, `%${search}%`),
            ilike(schema.payments.method, `%${search}%`),
          )
        : undefined,
    );
    const [data, count] = await Promise.all([
      db
        .select({
          id: schema.payments.id,
          clientId: schema.payments.clientId,
          clientName: schema.clients.name,
          receivedAt: schema.payments.receivedAt,
          amountPaise: schema.payments.amountPaise,
          allocatedPaise: schema.payments.allocatedPaise,
          method: schema.payments.method,
          reference: schema.payments.reference,
        })
        .from(schema.payments)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.payments.clientId))
        .where(condition)
        .orderBy(desc(schema.payments.receivedAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ total: sql<number>`count(*)` })
        .from(schema.payments)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.payments.clientId))
        .where(condition),
    ]);
    return { data, meta: { page, pageSize, total: Number(count[0]?.total ?? 0) } };
  }
  async createPayment(input: CreatePaymentInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [client] = await tx
        .select({ id: schema.clients.id })
        .from(schema.clients)
        .where(
          and(
            eq(schema.clients.id, input.clientId),
            eq(schema.clients.status, "active"),
            isNull(schema.clients.deletedAt),
          ),
        )
        .limit(1);
      if (!client)
        throw new BadRequestException({
          error: { code: "INVALID_CLIENT", message: "Choose an active client" },
        });
      const allocations = new Map<string, number>();
      for (const item of input.allocations) {
        if (allocations.has(item.invoiceId))
          throw new BadRequestException({
            error: { code: "DUPLICATE_ALLOCATION", message: "Each invoice can be allocated only once per payment" },
          });
        allocations.set(item.invoiceId, item.amountPaise);
      }
      const allocated = [...allocations.values()].reduce((sum, n) => sum + n, 0);
      if (allocated > input.amountPaise)
        throw new BadRequestException({
          error: { code: "OVER_ALLOCATED", message: "Allocations can’t exceed the payment amount" },
        });
      const allocationRows = [...allocations.entries()]
        .map(([invoiceId, amountPaise]) => ({ invoiceId, amountPaise }))
        .sort((left, right) => left.invoiceId.localeCompare(right.invoiceId));
      for (const { invoiceId } of allocationRows) {
        const [invoice] = await tx
          .select()
          .from(schema.invoices)
          .where(
            and(
              eq(schema.invoices.id, invoiceId),
              eq(schema.invoices.clientId, input.clientId),
              isNull(schema.invoices.deletedAt),
            ),
          )
          .limit(1);
        if (!invoice || !["sent", "partially_paid", "overdue"].includes(invoice.status))
          throw new BadRequestException({
            error: {
              code: "INVALID_INVOICE",
              message: "Payment allocations must use an issued invoice for this client",
            },
          });
      }
      const [payment] = await tx
        .insert(schema.payments)
        .values({
          clientId: input.clientId,
          receivedAt: day(input.receivedAt),
          amountPaise: input.amountPaise,
          method: input.method,
          reference: input.reference,
          createdBy: actorId,
        })
        .returning();
      const [reservedPayment] = await tx
        .update(schema.payments)
        .set({ allocatedPaise: sql`${schema.payments.allocatedPaise} + ${allocated}`, updatedAt: new Date() })
        .where(
          and(
            eq(schema.payments.id, payment.id),
            isNull(schema.payments.deletedAt),
            sql`${schema.payments.allocatedPaise} + ${allocated} <= ${schema.payments.amountPaise}`,
          ),
        )
        .returning();
      if (!reservedPayment)
        throw new BadRequestException({
          error: { code: "OVER_ALLOCATED", message: "Payment is no longer eligible for these allocations" },
        });
      const appliedAllocations: Array<{ invoiceId: string; amountPaise: number; paidPaise: number }> = [];
      for (const { invoiceId, amountPaise } of allocationRows) {
        // PostgreSQL acquires a row lock for this conditional update and re-checks
        // the balance predicate after a concurrent allocation commits.
        const [invoice] = await tx
          .update(schema.invoices)
          .set({
            paidPaise: sql`${schema.invoices.paidPaise} + ${amountPaise}`,
            status: sql`case when ${schema.invoices.paidPaise} + ${amountPaise} = ${schema.invoices.totalPaise} then 'paid'::invoice_status else 'partially_paid'::invoice_status end`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.invoices.id, invoiceId),
              eq(schema.invoices.clientId, input.clientId),
              isNull(schema.invoices.deletedAt),
              sql`${schema.invoices.status} in ('sent'::invoice_status, 'partially_paid'::invoice_status, 'overdue'::invoice_status)`,
              sql`${schema.invoices.paidPaise} + ${amountPaise} <= ${schema.invoices.totalPaise}`,
            ),
          )
          .returning({ id: schema.invoices.id, paidPaise: schema.invoices.paidPaise });
        if (!invoice)
          throw new BadRequestException({
            error: { code: "OVERPAYMENT", message: "Invoice is no longer eligible for this allocation" },
          });
        await tx
          .insert(schema.paymentAllocations)
          .values({ paymentId: payment.id, invoiceId: invoice.id, amountPaise, createdBy: actorId });
        appliedAllocations.push({ invoiceId: invoice.id, amountPaise, paidPaise: invoice.paidPaise });
      }
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "payments",
        action: "create",
        recordId: payment.id,
        summary: `Recorded payment of ${payment.amountPaise} paise`,
        after: { ...reservedPayment, allocations: appliedAllocations },
      });
      return { data: reservedPayment };
    });
  }
  async categories() {
    return {
      data: await db
        .select({ id: schema.expenseCategories.id, name: schema.expenseCategories.name })
        .from(schema.expenseCategories)
        .where(isNull(schema.expenseCategories.deletedAt))
        .orderBy(schema.expenseCategories.name),
    };
  }
  async listExpenses(page: number, pageSize: number, search?: string) {
    const condition = and(
      isNull(schema.expenses.deletedAt),
      search
        ? or(
            ilike(schema.expenses.description, `%${search}%`),
            ilike(schema.expenses.vendorName, `%${search}%`),
            ilike(schema.expenseCategories.name, `%${search}%`),
          )
        : undefined,
    );
    const [data, count] = await Promise.all([
      db
        .select({
          id: schema.expenses.id,
          categoryId: schema.expenses.categoryId,
          categoryName: schema.expenseCategories.name,
          vendorName: schema.expenses.vendorName,
          incurredAt: schema.expenses.incurredAt,
          description: schema.expenses.description,
          amountPaise: schema.expenses.amountPaise,
          taxPaise: schema.expenses.taxPaise,
          receiptAssetId: schema.expenses.receiptAssetId,
          status: schema.expenses.status,
        })
        .from(schema.expenses)
        .innerJoin(schema.expenseCategories, eq(schema.expenseCategories.id, schema.expenses.categoryId))
        .where(condition)
        .orderBy(desc(schema.expenses.incurredAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ total: sql<number>`count(*)` })
        .from(schema.expenses)
        .innerJoin(schema.expenseCategories, eq(schema.expenseCategories.id, schema.expenses.categoryId))
        .where(condition),
    ]);
    return { data, meta: { page, pageSize, total: Number(count[0]?.total ?? 0) } };
  }
  async createExpense(input: CreateExpenseInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [expense] = await tx
        .insert(schema.expenses)
        .values({
          categoryId: input.categoryId,
          vendorName: input.vendorName,
          incurredAt: day(input.incurredAt),
          description: input.description,
          amountPaise: input.amountPaise,
          taxPaise: input.taxPaise,
          status: "approved",
          createdBy: actorId,
        })
        .returning();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "expenses",
        action: "create",
        recordId: expense.id,
        summary: `Recorded expense ${expense.description}`,
        after: expense,
      });
      return { data: expense };
    });
  }
  async updateExpense(id: string, input: UpdateExpenseInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx.select().from(schema.expenses).where(and(eq(schema.expenses.id, id), isNull(schema.expenses.deletedAt))).limit(1);
      if (!before) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Expense not found" } });
      const [category] = await tx.select({ id: schema.expenseCategories.id }).from(schema.expenseCategories).where(and(eq(schema.expenseCategories.id, input.categoryId), isNull(schema.expenseCategories.deletedAt))).limit(1);
      if (!category) throw new BadRequestException({ error: { code: "INVALID_CATEGORY", message: "Choose an active expense category" } });
      const [expense] = await tx.update(schema.expenses).set({ categoryId: input.categoryId, vendorName: input.vendorName, incurredAt: day(input.incurredAt), description: input.description, amountPaise: input.amountPaise, taxPaise: input.taxPaise, updatedAt: new Date() }).where(and(eq(schema.expenses.id, id), isNull(schema.expenses.deletedAt))).returning();
      await tx.insert(schema.auditLogs).values({ actorId, module: "expenses", action: "edit", recordId: id, summary: `Updated expense ${expense.description}`, before, after: expense });
      return { data: expense };
    });
  }

  async attachExpenseReceipt(
    id: string,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
    actorId: string,
  ) {
    const [expense] = await db
      .select()
      .from(schema.expenses)
      .where(and(eq(schema.expenses.id, id), isNull(schema.expenses.deletedAt)))
      .limit(1);
    if (!expense) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Expense not found" } });
    const ext =
      file.mimetype === "application/pdf" ? ".pdf" : file.mimetype === "image/png" ? ".png" : ".jpg";
    const storageKey = `receipts/${randomUUID()}${ext}`;
    const root = path.resolve(process.env.UPLOAD_DIR ?? "./storage");
    const target = path.resolve(root, storageKey);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.buffer, { flag: "wx" });
    try {
      return await db.transaction(async (tx) => {
        const [asset] = await tx
          .insert(schema.fileAssets)
          .values({
            storageKey,
            filename: path
              .basename(file.originalname)
              .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
              .slice(-200),
            mimeType: file.mimetype,
            sizeBytes: file.size,
            uploadedBy: actorId,
            createdBy: actorId,
          })
          .returning();
        const [updated] = await tx
          .update(schema.expenses)
          .set({ receiptAssetId: asset.id, updatedAt: new Date() })
          .where(eq(schema.expenses.id, id))
          .returning();
        await tx
          .insert(schema.auditLogs)
          .values({
            actorId,
            module: "expenses",
            action: "edit",
            recordId: id,
            summary: `Attached a receipt to ${expense.description}`,
            before: { receiptAssetId: expense.receiptAssetId },
            after: { receiptAssetId: asset.id },
          });
        return { data: updated };
      });
    } catch (error) {
      await unlink(target).catch(() => undefined);
      throw error;
    }
  }
  async removeExpense(id: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.expenses)
        .where(and(eq(schema.expenses.id, id), isNull(schema.expenses.deletedAt)))
        .limit(1);
      if (!before)
        throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Expense not found" } });
      await tx
        .update(schema.expenses)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.expenses.id, id));
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "expenses",
        action: "delete",
        recordId: id,
        summary: `Archived expense ${before.description}`,
        before,
      });
      return { data: { id, deleted: true } };
    });
  }
}
