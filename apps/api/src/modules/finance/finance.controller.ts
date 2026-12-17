import {
  BadRequestException,
  Body,
  Controller,
  Inject,
  Delete,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  createExpenseSchema,
  createInvoiceSchema,
  invoiceDatesSchema,
  createPaymentSchema,
  paginationSchema,
} from "@vallyron/shared";
import type { Request } from "express";
import { RequirePermission } from "../../common/access.guard.js";
import { FinanceService } from "./finance.service.js";
import { dateRangeSchema } from "@vallyron/shared";
import { reportQueue } from "../jobs/queues.js";
type UserRequest = Request & { userId: string };
@Controller()
export class FinanceController {
  constructor(@Inject(FinanceService) private readonly finance: FinanceService) {}
  @Get("invoices") @RequirePermission("invoices", "view") invoices(@Query() query: Record<string, unknown>) {
    const q = paginationSchema.parse(query);
    return this.finance.listInvoices(q.page, q.pageSize, q.search);
  }
  @Get("invoices/:id") @RequirePermission("invoices", "view") invoice(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.finance.getInvoice(id);
  }
  @Post("invoices") @RequirePermission("invoices", "create") createInvoice(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.finance.createInvoice(createInvoiceSchema.parse(body), req.userId);
  }
  @Patch("invoices/:id") @RequirePermission("invoices", "edit")
  updateDraftInvoice(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    const { issueDate, dueDate } = invoiceDatesSchema.parse(body);
    return this.finance.updateDraftDates(id, issueDate, dueDate, req.userId);
  }
  @Delete("invoices/:id") @RequirePermission("invoices", "delete")
  deleteDraftInvoice(@Param("id", ParseUUIDPipe) id: string, @Req() req: UserRequest) {
    return this.finance.deleteDraft(id, req.userId);
  }
  @Post("invoices/:id/pdf") @RequirePermission("invoices", "export") async invoicePdf(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    await this.finance.getInvoice(id);
    const job = await reportQueue.add(
      "create-pdf",
      { kind: "invoice", invoiceId: id, actorId: req.userId },
      { removeOnComplete: 500, removeOnFail: 2000 },
    );
    return { data: { jobId: job.id } };
  }
  @Post("profit-loss/pdf") @RequirePermission("reports", "export") async profitLossPdf(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    const range = dateRangeSchema.parse(body);
    const job = await reportQueue.add(
      "create-pdf",
      {
        kind: "pnl",
        from: range.from.toISOString().slice(0, 10),
        to: range.to.toISOString().slice(0, 10),
        actorId: req.userId,
      },
      { removeOnComplete: 500, removeOnFail: 2000 },
    );
    return { data: { jobId: job.id } };
  }
  @Post("invoices/:id/send") @RequirePermission("invoices", "edit") sendInvoice(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    return this.finance.sendInvoice(id, req.userId);
  }
  @Post("invoices/:id/void") @RequirePermission("invoices", "delete") voidInvoice(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    return this.finance.voidInvoice(id, req.userId);
  }
  @Get("payments") @RequirePermission("payments", "view") payments(@Query() query: Record<string, unknown>) {
    const q = paginationSchema.parse(query);
    return this.finance.listPayments(q.page, q.pageSize, q.search);
  }
  @Post("payments") @RequirePermission("payments", "create") createPayment(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.finance.createPayment(createPaymentSchema.parse(body), req.userId);
  }
  @Get("expenses/categories") @RequirePermission("expenses", "view") categories() {
    return this.finance.categories();
  }
  @Get("expenses") @RequirePermission("expenses", "view") expenses(@Query() query: Record<string, unknown>) {
    const q = paginationSchema.parse(query);
    return this.finance.listExpenses(q.page, q.pageSize, q.search);
  }
  @Post("expenses") @RequirePermission("expenses", "create") createExpense(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.finance.createExpense(createExpenseSchema.parse(body), req.userId);
  }
  @Post("expenses/:id/receipt")
  @RequirePermission("expenses", "edit")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        if (!["application/pdf", "image/jpeg", "image/png"].includes(file.mimetype))
          return callback(
            new BadRequestException({
              error: { code: "UNSUPPORTED_FILE", message: "Upload a PDF, JPEG or PNG receipt" },
            }),
            false,
          );
        callback(null, true);
      },
    }),
  )
  attachReceipt(
    @Param("id", ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: UserRequest,
  ) {
    if (!file)
      throw new BadRequestException({
        error: { code: "MISSING_FILE", message: "Choose a receipt file to upload" },
      });
    return this.finance.attachExpenseReceipt(id, file, req.userId);
  }
  @Patch("expenses/:id") @RequirePermission("expenses", "edit")
  updateExpense(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    return this.finance.updateExpense(id, createExpenseSchema.parse(body), req.userId);
  }
  @Delete("expenses/:id") @RequirePermission("expenses", "delete") removeExpense(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    return this.finance.removeExpense(id, req.userId);
  }
}
