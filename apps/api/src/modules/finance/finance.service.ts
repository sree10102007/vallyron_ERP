import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { deletePrivateFile, writePrivateFile } from "../../common/file-storage.js";
import { db, schema } from "@vallyron/db";
import type { CreateExpenseInput, CreateInvoiceInput, CreatePaymentInput } from "@vallyron/shared";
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
      .select()
      .from(schema.invoices)
      .where(and(eq(schema.invoices.id, id), isNull(schema.invoices.deletedAt)))
      .limit(1);
    if (!invoice) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Invoice not found" } });
    const [lines, taxes, allocations] = await Promise.all([
      db.select().from(schema.invoiceLineItems).where(eq(schema.invoiceLineItems.invoiceId, id)),
      db.select().from(schema.invoiceTaxes).where(eq(schema.invoiceTaxes.invoiceId, id)),
      db.select().from(schema.paymentAllocations).where(eq(schema.paymentAllocations.invoiceId, id)),
    ]);
    return { data: { ...invoice, lines, taxes, allocations } };
  }
  async createInvoice(input: CreateInvoiceInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [client] = await tx
        .select({ id: schema.clients.id })
        .from(schema.clients)
        .where(and(eq(schema.clients.id, input.clientId), isNull(schema.clients.deletedAt)))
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
      let cumulativeBase = 0;
      let allocated = 0;
      const invoiceDiscounts = baseRows.map(({ base }) => {
        cumulativeBase += base;
        const next = Math.round(input.discountPaise * (cumulativeBase / (subtotal || 1)));
        const share = next - allocated;
        allocated = next;
        return share;
      });
      const computed = baseRows.map((row, index) => {
        const taxable = row.base - invoiceDiscounts[index]!;
        const tax = Math.round((taxable * row.line.taxRateBps) / 10000);
        return { ...row, taxable, tax, total: taxable + tax };
      });
      const taxTotal = computed.reduce((s, row) => s + row.tax, 0);
      const total = computed.reduce((s, row) => s + row.total, 0);
      if (![subtotal, total, taxTotal, ...computed.flatMap(({ line, total }) => [
        Math.round(line.quantity * 1000), line.unitPricePaise, line.discountPaise, total,
      ])].every((value) => Number.isInteger(value) && value >= 0 && value <= 2_147_483_647))
        throw new BadRequestException("An invoice amount or quantity is too large.");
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
            quantityMilli: Math.round(row.line.quantity * 1000),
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
  async updateDraftDates(id: string, issueDate: Date, dueDate: Date, actorId: string) {
    if (dueDate < issueDate) throw new BadRequestException("Due date must be on or after the issue date.");
    return this.changeDraft(id, actorId, { issueDate: day(issueDate), dueDate: day(dueDate) });
  }

  async deleteDraft(id: string, actorId: string) {
    return this.changeDraft(id, actorId, { deletedAt: new Date() });
  }

  private async changeDraft(id: string, actorId: string, changes: {
    issueDate?: string; dueDate?: string; deletedAt?: Date;
  }) {
    const table = schema.invoices;
    return db.transaction(async (tx) => {
      const [before] = await tx.select().from(table).where(and(eq(table.id, id), isNull(table.deletedAt))).for("update");
      if (!before) throw new NotFoundException("Invoice not found.");
      if (before.status !== "draft" || before.paidPaise > 0)
        throw new BadRequestException("Only unpaid draft invoices can be edited or deleted.");
      const [after] = await tx.update(table).set({ ...changes, updatedAt: new Date() }).where(eq(table.id, id)).returning();
      await tx.insert(schema.auditLogs).values({
        actorId, module: "invoices", action: changes.deletedAt ? "delete" : "edit", recordId: id,
        summary: `${changes.deletedAt ? "Deleted" : "Updated"} draft invoice ${before.invoiceNumber}`, before, after,
      });
      return { data: after };
    });
  }

  async sendInvoice(id: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.invoices)
        .where(and(eq(schema.invoices.id, id), isNull(schema.invoices.deletedAt)))
        .limit(1).for("update");
      if (!before)
        throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Invoice not found" } });
      if (before.status !== "draft")
        throw new BadRequestException({
          error: { code: "INVALID_STATUS", message: "Only draft invoices can be issued" },
        });
      const [invoice] = await tx
        .update(schema.invoices)
        .set({ status: "sent", issuedAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.invoices.id, id))
        .returning();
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
  async voidInvoice(id: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.invoices)
        .where(and(eq(schema.invoices.id, id), isNull(schema.invoices.deletedAt)))
        .limit(1).for("update");
      if (!before)
        throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Invoice not found" } });
      if (before.paidPaise > 0)
        throw new BadRequestException({
          error: { code: "PAYMENTS_EXIST", message: "An invoice with payments can’t be voided" },
        });
      const [invoice] = await tx
        .update(schema.invoices)
        .set({ status: "void", updatedAt: new Date() })
        .where(eq(schema.invoices.id, id))
        .returning();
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
        .where(and(eq(schema.clients.id, input.clientId), isNull(schema.clients.deletedAt)))
        .limit(1);
      if (!client)
        throw new BadRequestException({
          error: { code: "INVALID_CLIENT", message: "Choose an active client" },
        });
      const allocations = new Map<string, number>();
      for (const item of input.allocations)
        allocations.set(item.invoiceId, (allocations.get(item.invoiceId) ?? 0) + item.amountPaise);
      const allocated = [...allocations.values()].reduce((sum, n) => sum + n, 0);
      if (allocated > input.amountPaise)
        throw new BadRequestException({
          error: { code: "OVER_ALLOCATED", message: "Allocations can’t exceed the payment amount" },
        });
      const invoiceRows = [];
      for (const [invoiceId, amountPaise] of allocations) {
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
        if (!invoice || invoice.status === "void" || invoice.status === "draft")
          throw new BadRequestException({
            error: {
              code: "INVALID_INVOICE",
              message: "Payment allocations must use an issued invoice for this client",
            },
          });
        if (amountPaise > invoice.totalPaise - invoice.paidPaise)
          throw new BadRequestException({
            error: {
              code: "OVERPAYMENT",
              message: `Allocation exceeds the balance on ${invoice.invoiceNumber}`,
            },
          });
        invoiceRows.push({ invoice, amountPaise });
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
      for (const { invoice, amountPaise } of invoiceRows) {
        await tx
          .insert(schema.paymentAllocations)
          .values({ paymentId: payment.id, invoiceId: invoice.id, amountPaise, createdBy: actorId });
        const paid = invoice.paidPaise + amountPaise;
        await tx
          .update(schema.invoices)
          .set({
            paidPaise: paid,
            status: paid === invoice.totalPaise ? "paid" : "partially_paid",
            updatedAt: new Date(),
          })
          .where(eq(schema.invoices.id, invoice.id));
      }
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "payments",
        action: "create",
        recordId: payment.id,
        summary: `Recorded payment of ${payment.amountPaise} paise`,
        after: payment,
      });
      return { data: payment };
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

  async updateExpense(id: string, input: CreateExpenseInput, actorId: string) {
    const table = schema.expenses;
    return db.transaction(async (tx) => {
      const [before] = await tx.select().from(table)
        .where(and(eq(table.id, id), isNull(table.deletedAt))).for("update");
      if (!before) throw new NotFoundException("Expense not found.");
      const [after] = await tx.update(table).set({
        ...input, vendorName: input.vendorName ?? null, incurredAt: day(input.incurredAt), updatedAt: new Date(),
      }).where(eq(table.id, id)).returning();
      await tx.insert(schema.auditLogs).values({
        actorId, module: "expenses", action: "edit", recordId: id, summary: "Updated expense", before, after,
      });
      return { data: after };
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
    await writePrivateFile(storageKey, file.buffer);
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
      await deletePrivateFile(storageKey).catch(() => undefined);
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
