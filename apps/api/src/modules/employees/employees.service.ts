import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@vallyron/db";
import type { CreateEmployeeInput } from "@vallyron/shared";
import type { CreateSalaryRecordInput } from "@vallyron/shared";
import type { CreateDepartmentInput, CreateDesignationInput } from "@vallyron/shared";

@Injectable()
export class EmployeesService {
  private async validateAssignments(
    tx: Pick<typeof db, "select">,
    departmentId: string | undefined | null,
    designationId: string | undefined | null,
  ) {
    if (departmentId) {
      const [department] = await tx.select({ id: schema.departments.id }).from(schema.departments)
        .where(and(eq(schema.departments.id, departmentId), isNull(schema.departments.deletedAt))).limit(1);
      if (!department) throw new BadRequestException({ error: { code: "INVALID_DEPARTMENT", message: "Choose an active department" } });
    }
    if (designationId) {
      const [designation] = await tx.select({ departmentId: schema.designations.departmentId }).from(schema.designations)
        .where(and(eq(schema.designations.id, designationId), isNull(schema.designations.deletedAt))).limit(1);
      if (!designation) throw new BadRequestException({ error: { code: "INVALID_DESIGNATION", message: "Choose an active designation" } });
      if (designation.departmentId && designation.departmentId !== departmentId)
        throw new BadRequestException({ error: { code: "INVALID_DESIGNATION", message: "The designation belongs to a different department" } });
    }
  }
  async createDepartment(input: CreateDepartmentInput, actorId: string) {
    const [row] = await db
      .insert(schema.departments)
      .values({ ...input, createdBy: actorId })
      .returning();
    await db.insert(schema.auditLogs).values({
      actorId,
      module: "employees",
      action: "create",
      recordId: row.id,
      summary: `Created department ${row.name}`,
      after: row,
    });
    return { data: row };
  }
  async deleteDepartment(id: string, actorId: string) {
    const [before] = await db
      .select()
      .from(schema.departments)
      .where(and(eq(schema.departments.id, id), isNull(schema.departments.deletedAt)))
      .limit(1);
    if (!before)
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Department not found" } });
    await db
      .update(schema.departments)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.departments.id, id));
    await db.insert(schema.auditLogs).values({
      actorId,
      module: "employees",
      action: "delete",
      recordId: id,
      summary: `Archived department ${before.name}`,
      before,
    });
    return { data: { id, deleted: true } };
  }
  async createDesignation(input: CreateDesignationInput, actorId: string) {
    const [row] = await db
      .insert(schema.designations)
      .values({ name: input.name, departmentId: input.departmentId, createdBy: actorId })
      .returning();
    await db.insert(schema.auditLogs).values({
      actorId,
      module: "employees",
      action: "create",
      recordId: row.id,
      summary: `Created designation ${row.name}`,
      after: row,
    });
    return { data: row };
  }
  async deleteDesignation(id: string, actorId: string) {
    const [before] = await db
      .select()
      .from(schema.designations)
      .where(and(eq(schema.designations.id, id), isNull(schema.designations.deletedAt)))
      .limit(1);
    if (!before)
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Designation not found" } });
    await db
      .update(schema.designations)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.designations.id, id));
    await db.insert(schema.auditLogs).values({
      actorId,
      module: "employees",
      action: "delete",
      recordId: id,
      summary: `Archived designation ${before.name}`,
      before,
    });
    return { data: { id, deleted: true } };
  }
  async list(page: number, pageSize: number, search?: string) {
    const condition = and(
      isNull(schema.employees.deletedAt),
      search
        ? or(
            ilike(schema.employees.firstName, `%${search}%`),
            ilike(schema.employees.lastName, `%${search}%`),
            ilike(schema.employees.employeeCode, `%${search}%`),
            ilike(schema.employees.email, `%${search}%`),
          )
        : undefined,
    );
    const [data, count] = await Promise.all([
      db
        .select({
          id: schema.employees.id,
          employeeCode: schema.employees.employeeCode,
          firstName: schema.employees.firstName,
          lastName: schema.employees.lastName,
          email: schema.employees.email,
          status: schema.employees.status,
          startDate: schema.employees.startDate,
          department: schema.departments.name,
          designation: schema.designations.name,
        })
        .from(schema.employees)
        .leftJoin(schema.departments, eq(schema.departments.id, schema.employees.departmentId))
        .leftJoin(schema.designations, eq(schema.designations.id, schema.employees.designationId))
        .where(condition)
        .orderBy(desc(schema.employees.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ total: sql<number>`count(*)` })
        .from(schema.employees)
        .where(condition),
    ]);
    return { data, meta: { page, pageSize, total: Number(count[0]?.total ?? 0) } };
  }
  async referenceData() {
    const [departments, designations] = await Promise.all([
      db
        .select({ id: schema.departments.id, name: schema.departments.name })
        .from(schema.departments)
        .where(isNull(schema.departments.deletedAt)),
      db
        .select({
          id: schema.designations.id,
          name: schema.designations.name,
          departmentId: schema.designations.departmentId,
        })
        .from(schema.designations)
        .where(isNull(schema.designations.deletedAt)),
    ]);
    return { data: { departments, designations } };
  }
  async get(id: string) {
    const [employee] = await db
      .select({
        id: schema.employees.id,
        employeeCode: schema.employees.employeeCode,
        firstName: schema.employees.firstName,
        lastName: schema.employees.lastName,
        email: schema.employees.email,
        phone: schema.employees.phone,
        status: schema.employees.status,
        startDate: schema.employees.startDate,
        endDate: schema.employees.endDate,
        dateOfBirth: schema.employees.dateOfBirth,
        address: schema.employees.address,
        department: schema.departments.name,
        designation: schema.designations.name,
        departmentId: schema.employees.departmentId,
        designationId: schema.employees.designationId,
      })
      .from(schema.employees)
      .leftJoin(schema.departments, eq(schema.departments.id, schema.employees.departmentId))
      .leftJoin(schema.designations, eq(schema.designations.id, schema.employees.designationId))
      .where(and(eq(schema.employees.id, id), isNull(schema.employees.deletedAt)))
      .limit(1);
    if (!employee)
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Employee not found" } });
    const documents = await db
      .select({
        id: schema.employeeDocuments.id,
        documentType: schema.employeeDocuments.documentType,
        assetId: schema.employeeDocuments.assetId,
        filename: schema.fileAssets.filename,
        mimeType: schema.fileAssets.mimeType,
        uploadedBy: schema.fileAssets.uploadedBy,
        createdAt: schema.employeeDocuments.createdAt,
      })
      .from(schema.employeeDocuments)
      .innerJoin(schema.fileAssets, eq(schema.fileAssets.id, schema.employeeDocuments.assetId))
      .where(and(eq(schema.employeeDocuments.employeeId, id), isNull(schema.employeeDocuments.deletedAt)));
    return { data: { ...employee, documents } };
  }
  async uploadDocument(
    id: string,
    documentType: string,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
    actorId: string,
  ) {
    const [employee] = await db
      .select({ firstName: schema.employees.firstName, lastName: schema.employees.lastName })
      .from(schema.employees)
      .where(and(eq(schema.employees.id, id), isNull(schema.employees.deletedAt)))
      .limit(1);
    if (!employee)
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Employee not found" } });
    const extension =
      file.mimetype === "application/pdf" ? ".pdf" : file.mimetype === "image/png" ? ".png" : ".jpg";
    const storageKey = `employees/${randomUUID()}${extension}`;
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
        const [document] = await tx
          .insert(schema.employeeDocuments)
          .values({ employeeId: id, assetId: asset.id, documentType, createdBy: actorId })
          .returning();
        await tx.insert(schema.auditLogs).values({
          actorId,
          module: "employees",
          action: "create",
          recordId: id,
          summary: `Uploaded ${documentType} for ${employee.firstName} ${employee.lastName}`,
          after: { documentId: document.id, filename: asset.filename },
        });
        return {
          data: { ...document, assetId: asset.id, filename: asset.filename, mimeType: asset.mimeType },
        };
      });
    } catch (error) {
      await unlink(target).catch(() => undefined);
      throw error;
    }
  }
  async removeDocument(employeeId: string, documentId: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.employeeDocuments)
        .where(
          and(
            eq(schema.employeeDocuments.id, documentId),
            eq(schema.employeeDocuments.employeeId, employeeId),
            isNull(schema.employeeDocuments.deletedAt),
          ),
        )
        .limit(1);
      if (!before)
        throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Employee document not found" } });
      await tx
        .update(schema.employeeDocuments)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.employeeDocuments.id, documentId));
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "employees",
        action: "delete",
        recordId: employeeId,
        summary: `Archived employee document ${documentId}`,
        before,
      });
      return { data: { id: documentId, deleted: true } };
    });
  }
  async salary(id: string) {
    const [employee] = await db
      .select({ id: schema.employees.id })
      .from(schema.employees)
      .where(and(eq(schema.employees.id, id), isNull(schema.employees.deletedAt)))
      .limit(1);
    if (!employee)
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Employee not found" } });
    const records = await db
      .select()
      .from(schema.salaryRecords)
      .where(and(eq(schema.salaryRecords.employeeId, id), isNull(schema.salaryRecords.deletedAt)))
      .orderBy(desc(schema.salaryRecords.effectiveFrom));
    return { data: records };
  }
  async addSalary(id: string, input: CreateSalaryRecordInput, actorId: string) {
    const [employee] = await db
      .select({ firstName: schema.employees.firstName, lastName: schema.employees.lastName })
      .from(schema.employees)
      .where(and(eq(schema.employees.id, id), isNull(schema.employees.deletedAt)))
      .limit(1);
    if (!employee)
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Employee not found" } });
    return db.transaction(async (tx) => {
      const [record] = await tx
        .insert(schema.salaryRecords)
        .values({
          employeeId: id,
          amountPaise: input.amountPaise,
          payFrequency: input.payFrequency,
          effectiveFrom: input.effectiveFrom.toISOString().slice(0, 10),
          effectiveTo: input.effectiveTo?.toISOString().slice(0, 10),
          createdBy: actorId,
        })
        .returning();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "employees",
        action: "edit",
        recordId: id,
        summary: `Updated salary for ${employee.firstName} ${employee.lastName}`,
        after: {
          salaryRecordId: record.id,
          amountPaise: record.amountPaise,
          effectiveFrom: record.effectiveFrom,
        },
      });
      return { data: record };
    });
  }
  async create(input: CreateEmployeeInput, actorId: string) {
    return db.transaction(async (tx) => {
      await this.validateAssignments(tx, input.departmentId, input.designationId);
      const [row] = await tx
        .insert(schema.employees)
        .values({
          employeeCode: input.employeeCode,
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email,
          phone: input.phone || null,
          dateOfBirth: input.dateOfBirth?.toISOString().slice(0, 10) ?? null,
          address: input.address || null,
          departmentId: input.departmentId,
          designationId: input.designationId,
          managerId: input.managerId,
          status: input.status,
          startDate: input.startDate.toISOString().slice(0, 10),
          endDate: input.endDate?.toISOString().slice(0, 10) ?? null,
          createdBy: actorId,
        })
        .returning();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "employees",
        action: "create",
        recordId: row.id,
        summary: `Added employee ${row.firstName} ${row.lastName}`,
        after: row,
      });
      return { data: row };
    });
  }
  async update(id: string, input: Partial<CreateEmployeeInput>, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.employees)
        .where(and(eq(schema.employees.id, id), isNull(schema.employees.deletedAt)))
        .limit(1);
      if (!before)
        throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Employee not found" } });
      await this.validateAssignments(tx, input.departmentId ?? before.departmentId, input.designationId ?? before.designationId);
      const values = {
        ...input,
        startDate: input.startDate?.toISOString().slice(0, 10),
        endDate: input.endDate?.toISOString().slice(0, 10),
        dateOfBirth: input.dateOfBirth?.toISOString().slice(0, 10),
        updatedAt: new Date(),
      };
      const [row] = await tx
        .update(schema.employees)
        .set(values)
        .where(eq(schema.employees.id, id))
        .returning();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "employees",
        action: "edit",
        recordId: id,
        summary: `Updated employee ${row.firstName} ${row.lastName}`,
        before,
        after: row,
      });
      return { data: row };
    });
  }
  async remove(id: string, actorId: string) {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.employees)
        .where(and(eq(schema.employees.id, id), isNull(schema.employees.deletedAt)))
        .limit(1);
      if (!before)
        throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Employee not found" } });
      await tx
        .update(schema.employees)
        .set({ deletedAt: new Date(), status: "inactive", updatedAt: new Date() })
        .where(eq(schema.employees.id, id));
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "employees",
        action: "delete",
        recordId: id,
        summary: `Archived employee ${before.firstName} ${before.lastName}`,
        before,
      });
      return { data: { id, deleted: true } };
    });
  }
}
