import "../src/config/load-env.js";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@vallyron/db";
import { modules, actions } from "@vallyron/shared";
import { auth } from "../src/modules/auth/auth.js";

const email = process.env.SEED_ADMIN_EMAIL ?? "administrator@vallyron.local";
const password = process.env.SEED_ADMIN_PASSWORD ?? "vallyron";
if (process.env.NODE_ENV === "production" && !process.env.SEED_ADMIN_PASSWORD)
  throw new Error("Set SEED_ADMIN_PASSWORD before seeding a production workspace.");

async function main() {
  const [existing] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
  let adminId = existing?.id;
  if (!adminId) {
    const result = await auth.api.signUpEmail({ body: { name: "Administrator", email, password } });
    if (!result.user) throw new Error(`Unable to create ${email}`);
    adminId = result.user.id;
  }

  const roleIds = new Map<string, string>();
  for (const [key, name, description] of [
    ["super_admin", "Administrator", "Workspace administration"],
    ["employee", "Employee", "Shared team workspace access"],
  ] as const) {
    const [role] = await db.insert(schema.roles).values({ key, name, description, isSystem: true })
      .onConflictDoUpdate({ target: schema.roles.key, set: { name, description, isSystem: true } }).returning();
    roleIds.set(key, role?.id ?? (await db.select({ id: schema.roles.id }).from(schema.roles).where(eq(schema.roles.key, key)))[0]!.id);
  }
  const permissionIds = new Map<string, string>();
  for (const module of modules) for (const action of actions) {
    const [permission] = await db.insert(schema.permissions).values({ module, action }).onConflictDoNothing().returning();
    permissionIds.set(`${module}:${action}`, permission?.id ?? (await db.select({ id: schema.permissions.id }).from(schema.permissions).where(and(eq(schema.permissions.module, module), eq(schema.permissions.action, action))))[0]!.id);
  }
  for (const permissionKey of modules.flatMap((module) => actions.map((action) => `${module}:${action}`)))
    await db.insert(schema.rolePermissions).values({ roleId: roleIds.get("super_admin")!, permissionId: permissionIds.get(permissionKey)! }).onConflictDoNothing();
  for (const permissionKey of permissionIds.keys())
    await db.insert(schema.rolePermissions).values({ roleId: roleIds.get("employee")!, permissionId: permissionIds.get(permissionKey)! }).onConflictDoNothing();
  await db.delete(schema.userRoles).where(eq(schema.userRoles.userId, adminId));
  await db.insert(schema.userRoles).values({ userId: adminId, roleId: roleIds.get("super_admin")! }).onConflictDoNothing();
  const [adminEmployee] = await db.select({ id: schema.employees.id }).from(schema.employees).where(eq(schema.employees.userId, adminId));
  if (!adminEmployee)
    await db.insert(schema.employees).values({
      userId: adminId,
      employeeCode: "VLY-ADMIN",
      firstName: "Administrator",
      lastName: "",
      email,
      status: "active",
      startDate: new Date().toISOString().slice(0, 10),
      createdBy: adminId,
    });

  const [settings] = await db.select({ id: schema.companySettings.id }).from(schema.companySettings).limit(1);
  if (!settings) await db.insert(schema.companySettings).values({ name: "Vallyron" });

  const features = [
    ["home", "Home", "Your work, activity, notes and notifications."],
    ["projects", "Projects", "Project plans, assignments, progress and discussion."],
    ["my_work", "My work", "Personal todos and work updates."],
    ["activity", "Activity", "Shared team progress and decisions."],
    ["messages", "Messages & notes", "Team channels and direct conversations."],
    ["marketing", "Marketing", "Leads, calls and follow-ups."],
    ["clients", "Clients", "Client details and records."],
    ["employees", "People", "Team directory and activity."],
    ["finance", "Finance", "Invoices, payments and expenses."],
    ["attendance", "Attendance & leave", "Check in, check out and request leave."],
    ["payroll", "Payroll", "Employee salary records."],
    ["purchasing", "Vendors & purchasing", "Supplier directory and purchase orders."],
    ["inventory", "Inventory & assets", "Stock quantities and unit costs."],
    ["quotations", "Quotations", "Client quotes and expiry dates."],
    ["reports", "Reports", "Workspace, finance and outreach summaries."],
    ["notifications", "Notifications", "Updates that need your attention."],
  ] as const;
  for (const [key, label, description] of features)
    await db.insert(schema.workspaceFeatures).values({ key, label, description, enabled: true }).onConflictDoNothing();
  for (const [name, annualAllowance] of [["Annual leave", 18], ["Sick leave", 8], ["Personal leave", 4]] as const) {
    const [existingType] = await db.select({ id: schema.leaveTypes.id }).from(schema.leaveTypes).where(eq(schema.leaveTypes.name, name)).limit(1);
    if (!existingType) await db.insert(schema.leaveTypes).values({ name, annualAllowance });
  }
  console.log(`Workspace ready. Sign in as ${email}. No sample business records were created.`);
}

main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
