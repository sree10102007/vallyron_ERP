import { db, schema } from "@vallyron/db";
import { and, eq } from "drizzle-orm";
import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  createDepartmentSchema,
  createDesignationSchema,
  createEmployeeSchema,
  createEmployeeDocumentSchema,
  createSalaryRecordSchema,
  paginationSchema,
} from "@vallyron/shared";
import type { Request } from "express";
import { RequirePermission } from "../../common/access.guard.js";
import { EmployeesService } from "./employees.service.js";
type UserRequest = Request & { userId: string; sessionId: string };
@Controller("employees")
export class EmployeesController {
  constructor(@Inject(EmployeesService) private readonly employees: EmployeesService) {}
  @Get() @RequirePermission("employees", "view") list(@Query() query: Record<string, unknown>) {
    const q = paginationSchema.parse(query);
    return this.employees.list(q.page, q.pageSize, q.search);
  }
  @Post("presence")
  async presence(@Req() req: UserRequest) {
    await db.update(schema.authSessions).set({ lastSeenAt: new Date() })
      .where(and(eq(schema.authSessions.id, req.sessionId), eq(schema.authSessions.userId, req.userId)));
    return { data: { success: true } };
  }
  @Get("reference-data") @RequirePermission("employees", "view") refs() {
    return this.employees.referenceData();
  }
  @Post("departments") @RequirePermission("employees", "create") createDepartment(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.employees.createDepartment(createDepartmentSchema.parse(body), req.userId);
  }
  @Delete("departments/:id") @RequirePermission("employees", "delete") deleteDepartment(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    return this.employees.deleteDepartment(id, req.userId);
  }
  @Post("designations") @RequirePermission("employees", "create") createDesignation(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.employees.createDesignation(createDesignationSchema.parse(body), req.userId);
  }
  @Delete("designations/:id") @RequirePermission("employees", "delete") deleteDesignation(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    return this.employees.deleteDesignation(id, req.userId);
  }
  @Get(":id/salary") @RequirePermission("payroll", "view") salary(@Param("id", ParseUUIDPipe) id: string) {
    return this.employees.salary(id);
  }
  @Post(":id/salary") @RequirePermission("payroll", "edit") addSalary(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.employees.addSalary(id, createSalaryRecordSchema.parse(body), req.userId);
  }
  @Post(":id/documents")
  @RequirePermission("employees", "edit")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (!["application/pdf", "image/jpeg", "image/png"].includes(file.mimetype))
          return callback(
            new BadRequestException({
              error: { code: "UNSUPPORTED_FILE", message: "Upload a PDF, JPEG or PNG document" },
            }),
            false,
          );
        callback(null, true);
      },
    }),
  )
  uploadDocument(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: UserRequest,
  ) {
    const { documentType } = createEmployeeDocumentSchema.parse(body);
    if (!file)
      throw new BadRequestException({
        error: { code: "MISSING_FILE", message: "Choose a PDF, JPEG or PNG document up to 10 MB" },
      });
    return this.employees.uploadDocument(id, documentType, file, req.userId);
  }
  @Delete(":id/documents/:documentId")
  @RequirePermission("employees", "edit")
  removeDocument(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
    @Req() req: UserRequest,
  ) {
    return this.employees.removeDocument(id, documentId, req.userId);
  }
  @Get(":id") @RequirePermission("employees", "view") get(@Param("id", ParseUUIDPipe) id: string) {
    return this.employees.get(id);
  }
  @Post() @RequirePermission("employees", "create") create(@Body() body: unknown, @Req() req: UserRequest) {
    return this.employees.create(createEmployeeSchema.parse(body), req.userId);
  }
  @Patch(":id") @RequirePermission("employees", "edit") update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.employees.update(id, createEmployeeSchema.partial().parse(body), req.userId);
  }
  @Delete(":id") @RequirePermission("employees", "delete") remove(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    return this.employees.remove(id, req.userId);
  }
}
