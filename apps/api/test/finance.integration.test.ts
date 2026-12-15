import assert from "node:assert/strict";
import test, { after } from "node:test";
import { randomUUID } from "node:crypto";

const databaseUrl = process.env.FINANCE_TEST_DATABASE_URL;
const enabled = process.env.RUN_FINANCE_INTEGRATION === "1" && !!databaseUrl && /test/i.test(new URL(databaseUrl).pathname);

if (!enabled) {
  test("finance integration tests require an explicitly named test database", { skip: true }, () => {});
} else {
  process.env.DATABASE_URL = databaseUrl;
  const [{ default: postgres }, { FinanceService }, { db, schema }, { eq }] = await Promise.all([
    import("postgres"),
    import("../src/modules/finance/finance.service.js"),
    import("@vallyron/db"),
    import("drizzle-orm"),
  ]);
  const sql = postgres(databaseUrl, { max: 2 });
  const service = new FinanceService();
  const created = { clients: [] as string[], invoices: [] as string[], payments: [] as string[] };
  const actorId = randomUUID();

  async function client() {
    const [row] = await db.insert(schema.clients).values({ name: `Finance test ${randomUUID()}`, status: "active" }).returning();
    created.clients.push(row.id);
    return row.id;
  }
  async function invoice(clientId: string, totalPaise = 1000) {
    const [row] = await db
      .insert(schema.invoices)
      .values({
        invoiceNumber: `TEST-${randomUUID()}`,
        clientId,
        issueDate: "2026-01-01",
        dueDate: "2026-02-01",
        status: "sent",
        placeOfSupply: "KA",
        subtotalPaise: totalPaise,
        discountPaise: 0,
        taxPaise: 0,
        totalPaise,
        paidPaise: 0,
      })
      .returning();
    created.invoices.push(row.id);
    return row;
  }
  async function payment(clientId: string, allocations: Array<{ invoiceId: string; amountPaise: number }>, amountPaise = 1000) {
    const result = await service.createPayment(
      { clientId, receivedAt: new Date("2026-01-10"), amountPaise, method: "bank_transfer", allocations },
      actorId,
    );
    created.payments.push(result.data.id);
    return result.data;
  }
  async function paymentState(paymentId: string) {
    const [row] = await db.select().from(schema.payments).where(eq(schema.payments.id, paymentId));
    return row;
  }

  after(async () => {
    if (created.payments.length) await sql`delete from payment_allocations where payment_id = any(${created.payments}::uuid[])`;
    if (created.payments.length) await sql`delete from payments where id = any(${created.payments}::uuid[])`;
    if (created.invoices.length) await sql`delete from invoices where id = any(${created.invoices}::uuid[])`;
    if (created.clients.length) await sql`delete from clients where id = any(${created.clients}::uuid[])`;
    await sql.end();
  });

  test("normal, partial, and multi-invoice allocations keep exact paise balances, counters, and audit metadata", async () => {
    const clientId = await client();
    const first = await invoice(clientId, 1000);
    const second = await invoice(clientId, 2000);
    const recorded = await payment(clientId, [{ invoiceId: first.id, amountPaise: 500 }, { invoiceId: second.id, amountPaise: 1500 }], 2500);
    const [firstAfter, secondAfter, allocationRows, audits] = await Promise.all([
      db.select().from(schema.invoices).where(eq(schema.invoices.id, first.id)),
      db.select().from(schema.invoices).where(eq(schema.invoices.id, second.id)),
      db.select().from(schema.paymentAllocations).where(eq(schema.paymentAllocations.paymentId, recorded.id)),
      db.select().from(schema.auditLogs).where(eq(schema.auditLogs.recordId, recorded.id)),
    ]);
    assert.equal(firstAfter[0]?.paidPaise, 500);
    assert.equal(firstAfter[0]?.status, "partially_paid");
    assert.equal(secondAfter[0]?.paidPaise, 1500);
    assert.equal(allocationRows.length, 2);
    assert.equal(audits.length, 1);
    assert.equal(recorded.allocatedPaise, 2000);
    assert.equal((await paymentState(recorded.id))?.allocatedPaise, 2000);
    const auditAfter = audits[0]?.after as { allocatedPaise?: number; allocations?: Array<{ invoiceId: string; amountPaise: number }> };
    assert.equal(auditAfter.allocatedPaise, 2000);
    assert.deepEqual(
      auditAfter.allocations,
      [
        { invoiceId: first.id, amountPaise: 500, paidPaise: 500 },
        { invoiceId: second.id, amountPaise: 1500, paidPaise: 1500 },
      ].sort((left, right) => left.invoiceId.localeCompare(right.invoiceId)),
    );
  });

  test("duplicate IDs, invoice overpayment, and payment over-allocation leave no financial rows", async () => {
    const clientId = await client();
    const issued = await invoice(clientId);
    const otherIssued = await invoice(clientId);
    await assert.rejects(() => payment(clientId, [{ invoiceId: issued.id, amountPaise: 1 }, { invoiceId: issued.id, amountPaise: 1 }]));
    await assert.rejects(() => payment(clientId, [{ invoiceId: issued.id, amountPaise: 1001 }]));
    await assert.rejects(() => payment(clientId, [{ invoiceId: issued.id, amountPaise: 700 }, { invoiceId: otherIssued.id, amountPaise: 700 }], 1000));
    const [after] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, issued.id));
    assert.equal(after?.paidPaise, 0);
    const paymentRows = await db.select().from(schema.payments).where(eq(schema.payments.clientId, clientId));
    const allocationRows = await db.select().from(schema.paymentAllocations).where(eq(schema.paymentAllocations.invoiceId, issued.id));
    assert.equal(paymentRows.length, 0);
    assert.equal(allocationRows.length, 0);
  });

  test("draft invoices cannot receive allocations", async () => {
    const clientId = await client();
    const draft = await invoice(clientId);
    await db.update(schema.invoices).set({ status: "draft" }).where(eq(schema.invoices.id, draft.id));
    await assert.rejects(() => payment(clientId, [{ invoiceId: draft.id, amountPaise: 1 }]));
    const rows = await db.select().from(schema.payments).where(eq(schema.payments.clientId, clientId));
    assert.equal(rows.length, 0);
  });

  test("database financial constraints reject invalid invoice and payment counter balances", async () => {
    const clientId = await client();
    const issued = await invoice(clientId, 1000);
    const recorded = await payment(clientId, [{ invoiceId: issued.id, amountPaise: 1 }]);
    await assert.rejects(() =>
      sql`update invoices set paid_paise = 1001 where id = ${issued.id}::uuid`,
    );
    await assert.rejects(() =>
      sql`update payments set allocated_paise = amount_paise + 1 where id = ${recorded.id}::uuid`,
    );
  });

  test("same-payment allocation concurrency is not exposed by the current service design", { skip: true }, () => {
    // Payment creation owns both the payment row and its allocations in one transaction.
    // A concurrent allocation-to-existing-payment API is intentionally not present.
  });

  test("concurrent payments cannot overpay the same invoice and the losing transaction rolls back", async () => {
    const clientId = await client();
    const issued = await invoice(clientId, 1000);
    const results = await Promise.allSettled([
      payment(clientId, [{ invoiceId: issued.id, amountPaise: 1000 }]),
      payment(clientId, [{ invoiceId: issued.id, amountPaise: 1000 }]),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    const [after] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, issued.id));
    assert.equal(after?.paidPaise, 1000);
    assert.equal(after?.status, "paid");
    const allocations = await db.select().from(schema.paymentAllocations).where(eq(schema.paymentAllocations.invoiceId, issued.id));
    assert.equal(allocations.length, 1);
    const paymentRows = await db.select().from(schema.payments).where(eq(schema.payments.clientId, clientId));
    const auditRows = await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.module, "payments"));
    assert.equal(paymentRows.length, 1);
    assert.equal(paymentRows[0]?.allocatedPaise, 1000);
    assert.equal(auditRows.filter((row) => row.recordId === paymentRows[0]?.id).length, 1);
  });

  test("payment allocation racing with invoice void leaves either a void invoice or a paid invoice", async () => {
    const clientId = await client();
    const issued = await invoice(clientId, 1000);
    const results = await Promise.allSettled([
      payment(clientId, [{ invoiceId: issued.id, amountPaise: 1000 }]),
      service.voidInvoice(issued.id, actorId),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    const [after] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, issued.id));
    assert.ok(
      (after?.status === "void" && after.paidPaise === 0) ||
        (after?.status === "paid" && after.paidPaise === 1000),
    );
  });

  test("deleted clients and voided or deleted invoices cannot receive allocations", async () => {
    const clientId = await client();
    const issued = await invoice(clientId);
    await db.update(schema.clients).set({ deletedAt: new Date() }).where(eq(schema.clients.id, clientId));
    await assert.rejects(() => payment(clientId, [{ invoiceId: issued.id, amountPaise: 1 }]));
    const activeClientId = await client();
    const voidedInvoice = await invoice(activeClientId);
    await db.update(schema.invoices).set({ status: "void" }).where(eq(schema.invoices.id, voidedInvoice.id));
    await assert.rejects(() => payment(activeClientId, [{ invoiceId: voidedInvoice.id, amountPaise: 1 }]));
    const deletedInvoice = await invoice(activeClientId);
    await db.update(schema.invoices).set({ deletedAt: new Date() }).where(eq(schema.invoices.id, deletedInvoice.id));
    await assert.rejects(() => payment(activeClientId, [{ invoiceId: deletedInvoice.id, amountPaise: 1 }]));
  });

  test("inactive clients cannot receive payments", async () => {
    const clientId = await client();
    const issued = await invoice(clientId);
    await db.update(schema.clients).set({ status: "inactive" }).where(eq(schema.clients.id, clientId));
    await assert.rejects(() => payment(clientId, [{ invoiceId: issued.id, amountPaise: 1 }]));
  });
}
