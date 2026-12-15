import { z } from "zod";

export const roles = ["super_admin", "admin", "manager", "accountant", "employee"] as const;
export const modules = [
  "users",
  "roles",
  "settings",
  "audit",
  "dashboard",
  "clients",
  "employees",
  "invoices",
  "payments",
  "expenses",
  "projects",
  "attendance",
  "payroll",
  "vendors",
  "inventory",
  "quotations",
  "reports",
  "notifications",
] as const;
export const actions = ["view", "create", "edit", "delete", "export"] as const;
export const permissionSchema = z.object({ module: z.enum(modules), action: z.enum(actions) });
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(200).optional(),
});
export const idSchema = z.string().uuid();
export const gstinSchema = z
  .string()
  .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid GSTIN")
  .or(z.literal(""));
export const panSchema = z
  .string()
  .regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "Enter a valid PAN")
  .or(z.literal(""));
export const moneyPaiseSchema = z.number().int().nonnegative();

export const createClientSchema = z.object({
  name: z.string().trim().min(2).max(200),
  status: z.enum(["lead", "active", "inactive"]).default("lead"),
  industry: z.string().trim().max(100).optional(),
  ownerId: idSchema.optional(),
  gstin: gstinSchema.optional(),
  pan: panSchema.optional(),
  email: z.string().email().or(z.literal("")).optional(),
  phone: z.string().trim().max(30).optional(),
  billingAddress: z.string().trim().max(1000).optional(),
});
export const createClientContactSchema = z.object({
  name: z.string().trim().min(2).max(200),
  title: z.string().trim().max(100).optional(),
  email: z.string().email().or(z.literal("")).optional(),
  phone: z.string().trim().max(30).optional(),
  isPrimary: z.boolean().default(false),
});
export const createClientNoteSchema = z.object({ body: z.string().trim().min(2).max(5000) });
export const createClientDocumentSchema = z.object({ name: z.string().trim().min(2).max(200) });
export const createEmployeeDocumentSchema = z.object({
  documentType: z.string().trim().min(2).max(80),
});
export const createEmployeeSchema = z.object({
  employeeCode: z.string().trim().min(1).max(32),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  email: z.string().email(),
  phone: z.string().trim().max(30).optional(),
  dateOfBirth: z.preprocess((value) => (value === "" ? undefined : value), z.coerce.date().optional()),
  address: z.string().trim().max(1000).optional(),
  departmentId: idSchema.optional(),
  designationId: idSchema.optional(),
  managerId: idSchema.optional(),
  status: z.enum(["onboarding", "active", "offboarding", "inactive"]).default("active"),
  startDate: z.coerce.date(),
  endDate: z.preprocess((value) => (value === "" ? undefined : value), z.coerce.date().optional()),
});
export const createInvoiceLineSchema = z.object({
  description: z.string().trim().min(1).max(500),
  quantity: z.number().positive().refine(
    (value) => {
      const milli = value * 1000;
      return Number.isSafeInteger(Math.round(milli)) && Math.abs(milli - Math.round(milli)) < 0.0000001;
    },
    "Quantity supports at most three decimal places",
  ),
  unitPricePaise: moneyPaiseSchema,
  discountPaise: moneyPaiseSchema.default(0),
  taxRateBps: z.number().int().min(0).max(10000).default(0),
});
export const createInvoiceSchema = z.object({
  clientId: idSchema,
  issueDate: z.coerce.date(),
  dueDate: z.coerce.date(),
  placeOfSupply: z.string().length(2),
  discountPaise: moneyPaiseSchema.default(0),
  lines: z.array(createInvoiceLineSchema).min(1),
});
export const updateInvoiceSchema = createInvoiceSchema;
export const createPaymentSchema = z.object({
  clientId: idSchema,
  receivedAt: z.coerce.date(),
  amountPaise: z.number().int().positive(),
  method: z.enum(["bank_transfer", "upi", "cash", "cheque", "card", "other"]),
  reference: z.string().trim().max(120).optional(),
  allocations: z
    .array(z.object({ invoiceId: idSchema, amountPaise: z.number().int().positive() }))
    .default([]),
});
export const createExpenseSchema = z.object({
  categoryId: idSchema,
  vendorName: z.string().trim().max(200).optional(),
  incurredAt: z.coerce.date(),
  description: z.string().trim().min(2).max(500),
  amountPaise: z.number().int().positive(),
  taxPaise: moneyPaiseSchema.default(0),
});
export const updateExpenseSchema = createExpenseSchema;
export const updateCompanySchema = z.object({
  name: z.string().trim().min(2).max(200),
  address: z.string().trim().max(1000).optional(),
  gstin: gstinSchema.optional(),
  pan: panSchema.optional(),
  financialYearStartMonth: z.number().int().min(1).max(12),
});
export const createTaxRateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  rateBps: z.number().int().min(0).max(10000),
  activeFrom: z.coerce.date(),
  activeTo: z.coerce.date().optional(),
});
export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(200),
  email: z.string().email(),
  roleId: idSchema,
});
export const updateUserRolesSchema = z.object({ roleIds: z.array(idSchema).min(1) });
export const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(100),
  key: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-z][a-z0-9_]*$/),
  description: z.string().trim().max(500).optional(),
  permissions: z.array(permissionSchema).default([]),
});
export const updateRolePermissionsSchema = z.object({ permissions: z.array(permissionSchema) });
export const createSalaryRecordSchema = z.object({
  amountPaise: z.number().int().positive(),
  payFrequency: z.enum(["monthly", "annual", "hourly"]).default("monthly"),
  effectiveFrom: z.coerce.date(),
  effectiveTo: z.coerce.date().optional(),
});
export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
});
export const createDesignationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  departmentId: idSchema.optional(),
});
const optionalDateSchema = z.preprocess((value) => (value === "" ? undefined : value), z.coerce.date().optional());
const projectFieldsSchema = z.object({
  clientId: idSchema.optional(),
  name: z.string().trim().min(2).max(200),
  status: z.string().trim().min(1).max(30).optional(),
  budgetPaise: moneyPaiseSchema.default(0),
  startDate: optionalDateSchema,
  endDate: optionalDateSchema,
});
export const createProjectSchema = projectFieldsSchema
  .refine(
    (value) => !value.startDate || !value.endDate || value.startDate <= value.endDate,
    "Project end date must not be before its start date",
  );
export const updateProjectSchema = projectFieldsSchema.partial();
export const createTaskSchema = z.object({
  projectId: idSchema,
  assigneeId: idSchema.optional(),
  title: z.string().trim().min(2).max(200),
  status: z.string().trim().min(1).max(30).optional(),
  dueDate: optionalDateSchema,
});
export const updateTaskSchema = createTaskSchema.partial();
export const projectListQuerySchema = paginationSchema.extend({
  status: z.string().trim().min(1).max(30).optional(),
  clientId: idSchema.optional(),
});
export const taskListQuerySchema = paginationSchema.extend({
  status: z.string().trim().min(1).max(30).optional(),
  projectId: idSchema.optional(),
  assigneeId: idSchema.optional(),
});
export const dateRangeSchema = z
  .object({ from: z.coerce.date(), to: z.coerce.date() })
  .refine((v) => v.from <= v.to, "Start date must be before end date");
export type Role = (typeof roles)[number];
export type Module = (typeof modules)[number];
export type Action = (typeof actions)[number];
export type Permission = z.infer<typeof permissionSchema>;
export type CreateClientInput = z.infer<typeof createClientSchema>;
export type CreateClientContactInput = z.infer<typeof createClientContactSchema>;
export type CreateClientNoteInput = z.infer<typeof createClientNoteSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CreateTaxRateInput = z.infer<typeof createTaxRateSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type CreateSalaryRecordInput = z.infer<typeof createSalaryRecordSchema>;
export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type CreateDesignationInput = z.infer<typeof createDesignationSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ApiSuccess<T> = { data: T; meta?: { page: number; pageSize: number; total: number } };
export type ApiError = { error: { code: string; message: string; details?: unknown } };
