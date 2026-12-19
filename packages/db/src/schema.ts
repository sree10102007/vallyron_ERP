import { relations, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by"),
};
const softDelete = { deletedAt: timestamp("deleted_at", { withTimezone: true }) };
export const userStatusEnum = pgEnum("user_status", ["active", "invited", "disabled"]);
export const clientStatusEnum = pgEnum("client_status", ["lead", "active", "inactive"]);
export const employeeStatusEnum = pgEnum("employee_status", [
  "onboarding",
  "active",
  "offboarding",
  "inactive",
]);
export const invoiceStatusEnum = pgEnum("invoice_status", [
  "draft",
  "sent",
  "paid",
  "partially_paid",
  "overdue",
  "void",
]);
export const expenseStatusEnum = pgEnum("expense_status", ["pending", "approved", "rejected", "paid"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 200 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    status: userStatusEnum("status").notNull().default("active"),
    themePreference: varchar("theme_preference", { length: 10 }).notNull().default("dark"),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email)],
);
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("auth_sessions_token_uq").on(t.token), index("auth_sessions_user_idx").on(t.userId)],
);
export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshToken: text("refresh_token"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    idToken: text("id_token"),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (t) => [index("auth_accounts_user_idx").on(t.userId)],
);
export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index("auth_verifications_identifier_idx").on(t.identifier)],
);
export const roles = pgTable(
  "roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: varchar("key", { length: 50 }).notNull(),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    isSystem: boolean("is_system").notNull().default(false),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("roles_key_uq").on(t.key)],
);
export const permissions = pgTable(
  "permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    module: varchar("module", { length: 50 }).notNull(),
    action: varchar("action", { length: 20 }).notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("permissions_module_action_uq").on(t.module, t.action)],
);
export const userRoles = pgTable(
  "user_roles",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.userId, t.roleId] })],
);
export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionId] })],
);
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 20 }).notNull(),
    module: varchar("module", { length: 50 }).notNull(),
    recordId: uuid("record_id"),
    summary: text("summary").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    ipAddress: text("ip_address"),
    ...timestamps,
  },
  (t) => [
    index("audit_logs_created_idx").on(t.createdAt),
    index("audit_logs_record_idx").on(t.module, t.recordId),
  ],
);
export const companySettings = pgTable("company_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  logoAssetId: uuid("logo_asset_id"),
  address: text("address"),
  gstin: varchar("gstin", { length: 15 }),
  pan: varchar("pan", { length: 10 }),
  financialYearStartMonth: integer("financial_year_start_month").notNull().default(4),
  ...timestamps,
});
export const taxRates = pgTable("tax_rates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  rateBps: integer("rate_bps").notNull(),
  activeFrom: date("active_from").notNull(),
  activeTo: date("active_to"),
  ...timestamps,
  ...softDelete,
});
export const fileAssets = pgTable(
  "file_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storageKey: text("storage_key").notNull(),
    filename: varchar("filename", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 150 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("file_assets_storage_key_uq").on(t.storageKey)],
);

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 200 }).notNull(),
    status: clientStatusEnum("status").notNull().default("lead"),
    industry: varchar("industry", { length: 100 }),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    gstin: varchar("gstin", { length: 15 }),
    pan: varchar("pan", { length: 10 }),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 30 }),
    billingAddress: text("billing_address"),
    ...timestamps,
    ...softDelete,
  },
  (t) => [index("clients_name_idx").on(t.name), index("clients_status_idx").on(t.status)],
);
export const clientContacts = pgTable(
  "client_contacts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    title: varchar("title", { length: 100 }),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 30 }),
    isPrimary: boolean("is_primary").notNull().default(false),
    ...timestamps,
    ...softDelete,
  },
  (t) => [index("client_contacts_client_idx").on(t.clientId)],
);
export const clientNotes = pgTable(
  "client_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    ...timestamps,
    ...softDelete,
  },
  (t) => [index("client_notes_client_idx").on(t.clientId)],
);
export const clientDocuments = pgTable("client_documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  assetId: uuid("asset_id")
    .notNull()
    .references(() => fileAssets.id),
  name: varchar("name", { length: 200 }).notNull(),
  ...timestamps,
  ...softDelete,
});
export const departments = pgTable(
  "departments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("departments_name_uq").on(t.name)],
);
export const designations = pgTable(
  "designations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
    name: varchar("name", { length: 120 }).notNull(),
    ...timestamps,
    ...softDelete,
  },
  (t) => [index("designations_department_idx").on(t.departmentId)],
);
export const employees = pgTable(
  "employees",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    employeeCode: varchar("employee_code", { length: 32 }).notNull(),
    firstName: varchar("first_name", { length: 100 }).notNull(),
    lastName: varchar("last_name", { length: 100 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    githubUsername: varchar("github_username", { length: 39 }),
    linkedinUrl: varchar("linkedin_url", { length: 300 }),
    phone: varchar("phone", { length: 30 }),
    departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
    designationId: uuid("designation_id").references(() => designations.id, { onDelete: "set null" }),
    managerId: uuid("manager_id"),
    status: employeeStatusEnum("status").notNull().default("active"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    dateOfBirth: date("date_of_birth"),
    address: text("address"),
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("employees_code_uq").on(t.employeeCode),
    uniqueIndex("employees_email_uq").on(t.email),
    index("employees_department_idx").on(t.departmentId),
  ],
);
export const payrollPayments = pgTable("payroll_payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  employeeId: uuid("employee_id").notNull().references(() => employees.id),
  period: date("period").notNull(),
  paidOn: date("paid_on").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  method: varchar("method", { length: 24 }).notNull(),
  reference: varchar("reference", { length: 120 }),
  ...timestamps,
}, (table) => [index("payroll_payments_paid_on_idx").on(table.paidOn)]);

export const salaryRecords = pgTable(
  "employee_salary_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    amountPaise: integer("amount_paise").notNull(),
    payFrequency: varchar("pay_frequency", { length: 20 }).notNull().default("monthly"),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    ...timestamps,
    ...softDelete,
  },
  (t) => [index("salary_records_employee_idx").on(t.employeeId, t.effectiveFrom)],
);
export const employeeDocuments = pgTable("employee_documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  employeeId: uuid("employee_id")
    .notNull()
    .references(() => employees.id, { onDelete: "cascade" }),
  assetId: uuid("asset_id")
    .notNull()
    .references(() => fileAssets.id),
  documentType: varchar("document_type", { length: 80 }).notNull(),
  ...timestamps,
  ...softDelete,
});

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceNumber: varchar("invoice_number", { length: 40 }).notNull(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    issueDate: date("issue_date").notNull(),
    dueDate: date("due_date").notNull(),
    status: invoiceStatusEnum("status").notNull().default("draft"),
    placeOfSupply: varchar("place_of_supply", { length: 2 }).notNull(),
    subtotalPaise: integer("subtotal_paise").notNull(),
    discountPaise: integer("discount_paise").notNull().default(0),
    taxPaise: integer("tax_paise").notNull().default(0),
    totalPaise: integer("total_paise").notNull(),
    paidPaise: integer("paid_paise").notNull().default(0),
    notes: text("notes"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    uniqueIndex("invoices_number_uq").on(t.invoiceNumber),
    index("invoices_client_idx").on(t.clientId),
    index("invoices_due_idx").on(t.dueDate, t.status),
  ],
);
export const invoiceLineItems = pgTable(
  "invoice_line_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    description: varchar("description", { length: 500 }).notNull(),
    quantityMilli: integer("quantity_milli").notNull(),
    unitPricePaise: integer("unit_price_paise").notNull(),
    discountPaise: integer("discount_paise").notNull().default(0),
    taxRateBps: integer("tax_rate_bps").notNull().default(0),
    lineTotalPaise: integer("line_total_paise").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [index("invoice_lines_invoice_idx").on(t.invoiceId)],
);
export const invoiceTaxes = pgTable(
  "invoice_taxes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    lineItemId: uuid("line_item_id").references(() => invoiceLineItems.id, { onDelete: "cascade" }),
    component: varchar("component", { length: 8 }).notNull(),
    rateBps: integer("rate_bps").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    ...timestamps,
  },
  (t) => [index("invoice_taxes_invoice_idx").on(t.invoiceId)],
);
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    receivedAt: date("received_at").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    method: varchar("method", { length: 30 }).notNull(),
    reference: varchar("reference", { length: 120 }),
    notes: text("notes"),
    ...timestamps,
    ...softDelete,
  },
  (t) => [index("payments_client_idx").on(t.clientId), index("payments_received_idx").on(t.receivedAt)],
);
export const paymentAllocations = pgTable(
  "payment_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id),
    amountPaise: integer("amount_paise").notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("payment_allocations_pair_uq").on(t.paymentId, t.invoiceId),
    index("payment_allocations_invoice_idx").on(t.invoiceId),
  ],
);
export const expenseCategories = pgTable(
  "expense_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    parentId: uuid("parent_id"),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("expense_categories_name_uq").on(t.name)],
);
export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => expenseCategories.id),
    vendorName: varchar("vendor_name", { length: 200 }),
    incurredAt: date("incurred_at").notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    amountPaise: integer("amount_paise").notNull(),
    taxPaise: integer("tax_paise").notNull().default(0),
    receiptAssetId: uuid("receipt_asset_id").references(() => fileAssets.id, { onDelete: "set null" }),
    status: expenseStatusEnum("status").notNull().default("approved"),
    ...timestamps,
    ...softDelete,
  },
  (t) => [index("expenses_date_idx").on(t.incurredAt), index("expenses_category_idx").on(t.categoryId)],
);

// Phase 2 schema is present from day one; its routes and UI remain stubs.
export const projects = pgTable("projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  clientId: uuid("client_id").references(() => clients.id),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
  name: varchar("name", { length: 200 }).notNull(),
  description: text("description"),
  status: varchar("status", { length: 30 }).notNull().default("planned"),
  priority: varchar("priority", { length: 20 }).notNull().default("normal"),
  health: varchar("health", { length: 20 }).notNull().default("on_track"),
  budgetPaise: integer("budget_paise").notNull().default(0),
  startDate: date("start_date"),
  endDate: date("end_date"),
  ...timestamps,
  ...softDelete,
});
export const projectLinks = pgTable(
  "project_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 120 }).notNull(),
    url: text("url").notNull(),
    description: varchar("description", { length: 500 }),
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index("project_links_project_idx").on(t.projectId),
    uniqueIndex("project_links_active_project_url_uq").on(t.projectId, t.url).where(sql`${t.deletedAt} is null`),
  ],
);
export const tasks = pgTable("tasks", {
  ...timestamps,
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .references(() => projects.id, { onDelete: "set null" }),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
  kind: varchar("kind", { length: 60 }).notNull().default("work"),
  assigneeId: uuid("assignee_id").references(() => employees.id),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  status: varchar("status", { length: 30 }).notNull().default("todo"),
  priority: varchar("priority", { length: 20 }).notNull().default("normal"),
  dueDate: date("due_date"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  ...softDelete,
});
export const employeeAttendance = pgTable(
  "employee_attendance",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    workDate: date("work_date").notNull(),
    checkIn: timestamp("check_in", { withTimezone: true }),
    checkOut: timestamp("check_out", { withTimezone: true }),
    sessions: jsonb("sessions").$type<{ startedAt: string; endedAt: string; summary: string | null }[]>().default([]).notNull(),
    status: varchar("status", { length: 20 }).notNull(),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("attendance_employee_date_uq").on(t.employeeId, t.workDate)],
);
export const leaveTypes = pgTable("leave_types", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  annualAllowance: integer("annual_allowance").notNull().default(0),
  ...timestamps,
  ...softDelete,
});
export const leaveRequests = pgTable("leave_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  employeeId: uuid("employee_id")
    .notNull()
    .references(() => employees.id),
  leaveTypeId: uuid("leave_type_id")
    .notNull()
    .references(() => leaveTypes.id),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  approverId: uuid("approver_id").references(() => users.id),
  ...timestamps,
  ...softDelete,
});
export const vendors = pgTable("vendors", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  gstin: varchar("gstin", { length: 15 }),
  pan: varchar("pan", { length: 10 }),
  email: varchar("email", { length: 320 }),
  address: text("address"),
  ...timestamps,
  ...softDelete,
});
export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vendorId: uuid("vendor_id")
      .notNull()
      .references(() => vendors.id),
    orderNumber: varchar("order_number", { length: 40 }).notNull(),
    totalPaise: integer("total_paise").notNull(),
    status: varchar("status", { length: 30 }).notNull(),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("purchase_orders_number_uq").on(t.orderNumber)],
);
export const inventoryItems = pgTable(
  "inventory_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sku: varchar("sku", { length: 80 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    quantity: integer("quantity").notNull().default(0),
    unitCostPaise: integer("unit_cost_paise").notNull().default(0),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("inventory_items_sku_uq").on(t.sku)],
);
export const quotations = pgTable(
  "quotations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    quoteNumber: varchar("quote_number", { length: 40 }).notNull(),
    expiresAt: date("expires_at"),
    totalPaise: integer("total_paise").notNull(),
    status: varchar("status", { length: 30 }).notNull(),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("quotations_number_uq").on(t.quoteNumber)],
);
export const workUpdates = pgTable(
  "work_updates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    kind: varchar("kind", { length: 24 }).notNull().default("update"),
    summary: varchar("summary", { length: 200 }).notNull(),
    body: text("body"),
    ...timestamps,
  },
  (t) => [index("work_updates_author_idx").on(t.authorId, t.createdAt), index("work_updates_project_idx").on(t.projectId, t.createdAt)],
);
export const teams = pgTable(
  "teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 80 }).notNull(),
    nameKey: varchar("name_key", { length: 100 }).notNull(),
    description: varchar("description", { length: 500 }),
    ...timestamps,
    ...softDelete,
  },
  (t) => [uniqueIndex("teams_name_key_uq").on(t.nameKey)],
);
export const teamMembers = pgTable(
  "team_members",
  {
    teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.teamId, t.userId] }),
    index("team_members_user_idx").on(t.userId, t.teamId),
  ],
);
export const messageChannels = pgTable("message_channels", {
  id: uuid("id").defaultRandom().primaryKey(),
  teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
  name: varchar("name", { length: 60 }).notNull(),
  nameKey: varchar("name_key", { length: 120 }).notNull(),
  description: varchar("description", { length: 200 }),
  ...timestamps,
}, (t) => [uniqueIndex("message_channels_name_uq").on(t.nameKey)]);

export const teamMessages = pgTable(
  "team_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    recipientId: uuid("recipient_id").references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    channel: varchar("channel", { length: 40 }).notNull().default("team"),
    channelId: uuid("channel_id").references(() => messageChannels.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    ...timestamps,
  },
  (t) => [index("team_messages_channel_idx").on(t.channel, t.createdAt), index("team_messages_custom_channel_idx").on(t.channelId, t.createdAt), index("team_messages_direct_idx").on(t.authorId, t.recipientId, t.createdAt)],
);
export const marketingActivities = pgTable(
  "marketing_activities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    actorId: uuid("actor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 24 }).notNull().default("call"),
    outcome: varchar("outcome", { length: 40 }).notNull().default("connected"),
    notes: text("notes"),
    followUpAt: date("follow_up_at"),
    contactedAt: timestamp("contacted_at", { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [index("marketing_activities_actor_idx").on(t.actorId, t.contactedAt), index("marketing_activities_client_idx").on(t.clientId, t.contactedAt)],
);
export const workspaceFeatures = pgTable("workspace_features", {
  key: varchar("key", { length: 40 }).primaryKey(),
  label: varchar("label", { length: 100 }).notNull(),
  description: text("description").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  ...timestamps,
});
export const userFeaturePreferences = pgTable(
  "user_feature_preferences",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    featureKey: varchar("feature_key", { length: 40 }).notNull().references(() => workspaceFeatures.key, { onDelete: "cascade" }),
    enabled: boolean("enabled").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.featureKey] })],
);
export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 254 }).notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("invitations_token_hash_uq").on(t.tokenHash), index("invitations_email_idx").on(t.email, t.expiresAt)],
);
export const workNotifications = pgTable(
  "work_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recipientId: uuid("recipient_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    kind: varchar("kind", { length: 32 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body"),
    href: varchar("href", { length: 300 }),
    readAt: timestamp("read_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("work_notifications_user_idx").on(t.recipientId, t.readAt, t.createdAt)],
);
export const notificationTemplates = pgTable("notification_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  channel: varchar("channel", { length: 20 }).notNull(),
  subject: varchar("subject", { length: 250 }),
  body: text("body").notNull(),
  ...timestamps,
  ...softDelete,
});
export const scheduledReports = pgTable("scheduled_reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  schedule: text("schedule").notNull(),
  configuration: jsonb("configuration")
    .notNull()
    .default(sql`'{}'::jsonb`),
  ...timestamps,
  ...softDelete,
});

export const usersRelations = relations(users, ({ many }) => ({
  roles: many(userRoles),
  sessions: many(authSessions),
  clients: many(clients),
  employee: many(employees),
}));
export const clientsRelations = relations(clients, ({ many, one }) => ({
  contacts: many(clientContacts),
  notes: many(clientNotes),
  invoices: many(invoices),
  payments: many(payments),
  owner: one(users, { fields: [clients.ownerId], references: [users.id] }),
  projects: many(projects),
}));
export const invoicesRelations = relations(invoices, ({ many, one }) => ({
  lines: many(invoiceLineItems),
  taxes: many(invoiceTaxes),
  allocations: many(paymentAllocations),
  client: one(clients, { fields: [invoices.clientId], references: [clients.id] }),
}));
export const paymentsRelations = relations(payments, ({ many, one }) => ({
  allocations: many(paymentAllocations),
  client: one(clients, { fields: [payments.clientId], references: [clients.id] }),
}));
export const employeesRelations = relations(employees, ({ one, many }) => ({
  department: one(departments, { fields: [employees.departmentId], references: [departments.id] }),
  designation: one(designations, { fields: [employees.designationId], references: [designations.id] }),
  salaryRecords: many(salaryRecords),
  manager: one(employees, { fields: [employees.managerId], references: [employees.id] }),
}));
