import "dotenv/config";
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

  const [role] = await db.insert(schema.roles).values({ key: "super_admin", name: "Administrator", description: "Workspace administration", isSystem: true })
    .onConflictDoUpdate({ target: schema.roles.key, set: { name: "Administrator", isSystem: true } }).returning();
  const roleId = role?.id ?? (await db.select({ id: schema.roles.id }).from(schema.roles).where(eq(schema.roles.key, "super_admin")))[0]!.id;
  for (const module of modules) for (const action of actions) {
    const [permission] = await db.insert(schema.permissions).values({ module, action }).onConflictDoNothing().returning();
    const permissionId = permission?.id ?? (await db.select({ id: schema.permissions.id }).from(schema.permissions).where(and(eq(schema.permissions.module, module), eq(schema.permissions.action, action))))[0]!.id;
    await db.insert(schema.rolePermissions).values({ roleId, permissionId }).onConflictDoNothing();
  }
  await db.delete(schema.userRoles).where(eq(schema.userRoles.userId, adminId));
  await db.insert(schema.userRoles).values({ userId: adminId, roleId }).onConflictDoNothing();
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
  ] as const;
  for (const [key, label, description] of features)
    await db.insert(schema.workspaceFeatures).values({ key, label, description, enabled: true }).onConflictDoNothing();
  console.log(`Workspace ready. Sign in as ${email}. No sample business records were created.`);
}

main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
