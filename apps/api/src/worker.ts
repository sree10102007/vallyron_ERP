import "dotenv/config";
import PDFDocument from "pdfkit";
import { Worker } from "bullmq";
import nodemailer from "nodemailer";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { createWriteStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { db, schema } from "@vallyron/db";
import { redis } from "./modules/jobs/queues.js";

type EmailJob = { to: string; subject: string; text: string; html?: string };
type PdfJob =
  | { kind: "invoice"; invoiceId: string; actorId: string }
  | { kind: "pnl"; from: string; to: string; actorId: string };
const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? "./storage");
function money(paise: number) {
  return `₹${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(paise / 100)}`;
}
async function storePdf(
  filename: string,
  write: (doc: PDFKit.PDFDocument) => Promise<void>,
  actorId: string,
  access: { module: "invoices"; resourceId: string } | { module: "reports" },
) {
  await mkdir(path.join(uploadDir, "reports"), { recursive: true });
  const storageKey = `reports/${randomUUID()}-${filename}`;
  const absolute = path.join(uploadDir, storageKey);
  const doc = new PDFDocument({ size: "A4", margin: 48 });
  const stream = createWriteStream(absolute, { flags: "wx" });
  doc.pipe(stream);
  await write(doc);
  doc.end();
  await new Promise<void>((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
  const file = await stat(absolute);
  const [asset] = await db
    .insert(schema.fileAssets)
    .values({
      storageKey,
      filename,
      mimeType: "application/pdf",
      sizeBytes: file.size,
      uploadedBy: actorId,
      accessModule: access.module,
      accessResourceId: "resourceId" in access ? access.resourceId : null,
    })
    .returning();
  return asset.id;
}
async function makeInvoicePdf(invoiceId: string, actorId: string) {
  const [invoice] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId)).limit(1);
  if (!invoice) throw new Error("Invoice not found");
  const [client] = await db
    .select()
    .from(schema.clients)
    .where(eq(schema.clients.id, invoice.clientId))
    .limit(1);
  const [company] = await db.select().from(schema.companySettings).limit(1);
  const [lines, taxes, allocations] = await Promise.all([
    db.select().from(schema.invoiceLineItems).where(eq(schema.invoiceLineItems.invoiceId, invoiceId)),
    db.select().from(schema.invoiceTaxes).where(eq(schema.invoiceTaxes.invoiceId, invoiceId)),
    db
      .select({
        amountPaise: schema.paymentAllocations.amountPaise,
        paymentId: schema.paymentAllocations.paymentId,
      })
      .from(schema.paymentAllocations)
      .where(eq(schema.paymentAllocations.invoiceId, invoiceId)),
  ]);
  return storePdf(
    `${invoice.invoiceNumber}.pdf`,
    async (doc) => {
      doc
        .fontSize(24)
        .fillColor("#17142f")
        .text(company?.name ?? "Vallyron Technologies");
      doc
        .moveDown(0.3)
        .fontSize(10)
        .fillColor("#596174")
        .text(company?.address ?? "");
      doc.text(company?.gstin ? `GSTIN ${company.gstin}` : "");
      doc.moveDown(1.5).fillColor("#17142f").fontSize(22).text("TAX INVOICE");
      doc
        .moveDown(0.4)
        .fontSize(11)
        .fillColor("#4b5260")
        .text(`Invoice no.  ${invoice.invoiceNumber}`)
        .text(`Issue date  ${invoice.issueDate}`)
        .text(`Due date  ${invoice.dueDate}`)
        .text(`Status  ${invoice.status.replaceAll("_", " ").toUpperCase()}`);
      doc.moveDown(1);
      doc.fontSize(11).fillColor("#17142f").text("BILL TO");
      doc
        .fontSize(10)
        .fillColor("#4b5260")
        .text(client?.name ?? "Client")
        .text(client?.billingAddress ?? "")
        .text(client?.gstin ? `GSTIN ${client.gstin}` : "");
      doc.moveDown(1);
      const top = doc.y;
      doc.fillColor("#f1f0ff").rect(48, top, 499, 26).fill();
      doc
        .fillColor("#4c4b62")
        .fontSize(9)
        .text("DESCRIPTION", 56, top + 8, { width: 230 })
        .text("QTY", 292, top + 8, { width: 45, align: "right" })
        .text("RATE", 340, top + 8, { width: 90, align: "right" })
        .text("AMOUNT", 438, top + 8, { width: 100, align: "right" });
      let y = top + 34;
      for (const line of lines) {
        doc.fillColor("#252a34").fontSize(9).text(line.description, 56, y, { width: 230 });
        doc.text(String(line.quantityMilli / 1000), 292, y, { width: 45, align: "right" });
        doc.text(money(line.unitPricePaise), 340, y, { width: 90, align: "right" });
        doc.text(money(line.lineTotalPaise), 438, y, { width: 100, align: "right" });
        y += 26;
      }
      y += 8;
      doc.moveTo(340, y).lineTo(547, y).strokeColor("#e4e6ed").stroke();
      y += 14;
      doc
        .fontSize(10)
        .fillColor("#4b5260")
        .text("Subtotal", 340, y, { width: 95 })
        .text(money(invoice.subtotalPaise), 438, y, { width: 100, align: "right" });
      y += 18;
      if (invoice.discountPaise) {
        doc
          .text("Discount", 340, y, { width: 95 })
          .text(`−${money(invoice.discountPaise)}`, 438, y, { width: 100, align: "right" });
        y += 18;
      }
      for (const component of ["CGST", "SGST", "IGST"]) {
        const amount = taxes
          .filter((t) => t.component === component)
          .reduce((sum, t) => sum + t.amountPaise, 0);
        if (amount) {
          doc
            .text(`${component} GST`, 340, y, { width: 95 })
            .text(money(amount), 438, y, { width: 100, align: "right" });
          y += 18;
        }
      }
      doc
        .fontSize(12)
        .fillColor("#17142f")
        .text("Total due", 340, y, { width: 95 })
        .text(money(invoice.totalPaise), 438, y, { width: 100, align: "right" });
      y += 22;
      doc
        .fontSize(10)
        .fillColor("#4b5260")
        .text("Payments received", 340, y, { width: 95 })
        .text(money(invoice.paidPaise), 438, y, { width: 100, align: "right" });
      y += 18;
      doc
        .fontSize(12)
        .fillColor("#675cf5")
        .text("Balance", 340, y, { width: 95 })
        .text(money(invoice.totalPaise - invoice.paidPaise), 438, y, { width: 100, align: "right" });
      doc.moveDown(4).fontSize(9).fillColor("#8990a0").text("Thank you for your business.");
    },
    actorId,
    { module: "invoices", resourceId: invoice.id },
  );
}
async function makePnlPdf(from: string, to: string, actorId: string) {
  const [income, expenses] = await Promise.all([
    db
      .select({ date: schema.invoices.issueDate, total: schema.invoices.totalPaise })
      .from(schema.invoices)
      .where(
        and(
          sql`${schema.invoices.status} not in ('draft','void')`,
          gte(schema.invoices.issueDate, from),
          lte(schema.invoices.issueDate, to),
          sql`${schema.invoices.deletedAt} is null`,
        ),
      ),
    db
      .select({ date: schema.expenses.incurredAt, total: schema.expenses.amountPaise })
      .from(schema.expenses)
      .where(
        and(
          sql`${schema.expenses.status} in ('approved','paid')`,
          gte(schema.expenses.incurredAt, from),
          lte(schema.expenses.incurredAt, to),
          sql`${schema.expenses.deletedAt} is null`,
        ),
      ),
  ]);
  const monthly = new Map<string, { income: number; expense: number }>();
  for (const row of income) {
    const k = String(row.date).slice(0, 7);
    const x = monthly.get(k) ?? { income: 0, expense: 0 };
    x.income += row.total;
    monthly.set(k, x);
  }
  for (const row of expenses) {
    const k = String(row.date).slice(0, 7);
    const x = monthly.get(k) ?? { income: 0, expense: 0 };
    x.expense += row.total;
    monthly.set(k, x);
  }
  return storePdf(
    `profit-loss-${from}-${to}.pdf`,
    async (doc) => {
      const revenue = income.reduce((s, x) => s + x.total, 0);
      const spend = expenses.reduce((s, x) => s + x.total, 0);
      doc.fontSize(22).fillColor("#17142f").text("Profit & Loss Statement");
      doc.moveDown(0.3).fontSize(10).fillColor("#596174").text(`${from} to ${to}`);
      doc
        .moveDown(1.5)
        .fontSize(12)
        .fillColor("#17142f")
        .text(`Income     ${money(revenue)}`)
        .moveDown(0.5)
        .text(`Expenses   ${money(spend)}`)
        .moveDown(0.5)
        .fontSize(15)
        .text(`Net profit  ${money(revenue - spend)}`);
      doc.moveDown(2).fontSize(11).text("Monthly breakdown");
      doc.moveDown(0.6);
      for (const [key, row] of [...monthly.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        doc
          .fontSize(9)
          .fillColor("#252a34")
          .text(
            `${key}     Income ${money(row.income)}     Expenses ${money(row.expense)}     Profit ${money(row.income - row.expense)}`,
          );
      }
      doc
        .moveDown(2)
        .fontSize(8)
        .fillColor("#8990a0")
        .text("Prepared from issued invoices and approved expenses in Vallyron ERP.");
    },
    actorId,
    { module: "reports" },
  );
}

new Worker<EmailJob>(
  "vallyron-emails",
  async (job) => {
    const host = process.env.SMTP_HOST;
    if (!host) throw new Error("SMTP_HOST is not configured");
    const transport = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM ?? "Vallyron ERP <no-reply@localhost>",
      to: job.data.to,
      subject: job.data.subject,
      text: job.data.text,
      html: job.data.html,
    });
  },
  { connection: redis, concurrency: 5 },
);
new Worker<PdfJob>(
  "vallyron-reports",
  async (job) => {
    if (job.data.kind === "invoice")
      return { assetId: await makeInvoicePdf(job.data.invoiceId, job.data.actorId) };
    return { assetId: await makePnlPdf(job.data.from, job.data.to, job.data.actorId) };
  },
  { connection: redis, concurrency: 2 },
);
console.log("Vallyron job workers started.");
