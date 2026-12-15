import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@vallyron/db";
import { modules, actions } from "@vallyron/shared";
import { auth } from "../src/modules/auth/auth.js";

const password = process.env.SEED_ADMIN_PASSWORD ?? "";
if (password.length < 12)
  throw new Error("Set SEED_ADMIN_PASSWORD to at least 12 characters before seeding.");
const demoUsers = [
  {
    name: "Aarav Kulkarni",
    email: "aarav@vallyron.local",
    role: "super_admin",
    title: "Founder & CEO",
    department: "Leadership",
  },
  {
    name: "Ananya Rao",
    email: "ananya@vallyron.local",
    role: "manager",
    title: "Client Partner",
    department: "Client Success",
  },
  {
    name: "Rohan Mehta",
    email: "rohan@vallyron.local",
    role: "accountant",
    title: "Finance Lead",
    department: "Finance",
  },
  {
    name: "Diya Nair",
    email: "diya@vallyron.local",
    role: "employee",
    title: "Product Designer",
    department: "Product",
  },
  {
    name: "Kabir Shah",
    email: "kabir@vallyron.local",
    role: "employee",
    title: "Software Engineer",
    department: "Engineering",
  },
  {
    name: "Mira Iyer",
    email: "mira@vallyron.local",
    role: "employee",
    title: "Software Engineer",
    department: "Engineering",
  },
  {
    name: "Arjun Pillai",
    email: "arjun@vallyron.local",
    role: "employee",
    title: "QA Engineer",
    department: "Engineering",
  },
  {
    name: "Sana Khan",
    email: "sana@vallyron.local",
    role: "employee",
    title: "People Operations",
    department: "People",
  },
];
const demoClients = [
  {
    name: "Northstar Labs",
    industry: "Technology",
    gstin: "29AAACN1234B1Z8",
    pan: "AAACN1234B",
    state: "29",
    city: "Bengaluru",
  },
  {
    name: "Mango Tree Retail",
    industry: "Retail",
    gstin: "27AABCM5678D1Z4",
    pan: "AABCM5678D",
    state: "27",
    city: "Mumbai",
  },
  {
    name: "Bluepeak Health",
    industry: "Healthcare",
    gstin: "07AABCB2468E1Z2",
    pan: "AABCB2468E",
    state: "07",
    city: "New Delhi",
  },
  {
    name: "Saffron Finance Co.",
    industry: "Financial services",
    gstin: "36AABCS1357G1Z6",
    pan: "AABCS1357G",
    state: "36",
    city: "Hyderabad",
  },
  {
    name: "Monsoon Mobility",
    industry: "Transportation",
    gstin: "33AABCM9753H1Z9",
    pan: "AABCM9753H",
    state: "33",
    city: "Chennai",
  },
];
const categories = [
  "People & contractors",
  "Cloud infrastructure",
  "Office rent",
  "Travel",
  "Software & tools",
  "Professional services",
];
const roleDefaults: Record<string, string[]> = {
  super_admin: modules.flatMap((module) => actions.map((action) => `${module}:${action}`)),
  admin: modules
    .filter((module) => module !== "roles")
    .flatMap((module) => actions.map((action) => `${module}:${action}`)),
  manager: [
    "dashboard:view",
    "clients:view",
    "clients:create",
    "clients:edit",
    "employees:view",
    "invoices:view",
    "payments:view",
    "expenses:view",
    "projects:view",
    "attendance:view",
  ],
  accountant: [
    "dashboard:view",
    "clients:view",
    "invoices:view",
    "invoices:create",
    "invoices:edit",
    "invoices:export",
    "payments:view",
    "payments:create",
    "expenses:view",
    "expenses:create",
    "expenses:edit",
    "reports:view",
    "reports:export",
  ],
  employee: ["dashboard:view", "clients:view", "employees:view", "projects:view", "attendance:view"],
};

async function main() {
  const roleIds = new Map<string, string>();
  for (const key of ["super_admin", "admin", "manager", "accountant", "employee"]) {
    const [role] = await db
      .insert(schema.roles)
      .values({
        key,
        name: key
          .split("_")
          .map((s) => s[0]!.toUpperCase() + s.slice(1))
          .join(" "),
        isSystem: true,
      })
      .onConflictDoUpdate({
        target: schema.roles.key,
        set: {
          name: key
            .split("_")
            .map((s) => s[0]!.toUpperCase() + s.slice(1))
            .join(" "),
        },
      })
      .returning();
    roleIds.set(key, role.id);
  }
  const permissionIds = new Map<string, string>();
  for (const module of modules)
    for (const action of actions) {
      const [permission] = await db
        .insert(schema.permissions)
        .values({ module, action })
        .onConflictDoNothing()
        .returning();
      if (permission) permissionIds.set(`${module}:${action}`, permission.id);
      else {
        const [existing] = await db
          .select({ id: schema.permissions.id })
          .from(schema.permissions)
          .where(and(eq(schema.permissions.module, module), eq(schema.permissions.action, action)));
        permissionIds.set(`${module}:${action}`, existing!.id);
      }
    }
  for (const [key, keys] of Object.entries(roleDefaults))
    for (const permissionKey of keys) {
      const permissionId = permissionIds.get(permissionKey);
      if (!permissionId) continue;
      await db
        .insert(schema.rolePermissions)
        .values({ roleId: roleIds.get(key)!, permissionId })
        .onConflictDoNothing();
    }
  const userIds = new Map<string, string>();
  for (const person of demoUsers) {
    let [user] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, person.email));
    if (!user) {
      const result = await auth.api.signUpEmail({
        body: { name: person.name, email: person.email, password },
      });
      if (!result.user) throw new Error(`Unable to create seed user ${person.email}`);
      user = { id: result.user.id };
    }
    userIds.set(person.email, user.id);
    await db
      .insert(schema.userRoles)
      .values({ userId: user.id, roleId: roleIds.get(person.role)! })
      .onConflictDoNothing();
  }
  const superAdminId = userIds.get("aarav@vallyron.local")!;
  const [settings] = await db.select({ id: schema.companySettings.id }).from(schema.companySettings).limit(1);
  if (!settings)
    await db.insert(schema.companySettings).values({
      name: "Vallyron Technologies",
      address: "Indiranagar, Bengaluru, Karnataka, India",
      gstin: "29AABCV1234A1Z5",
      pan: "AABCV1234A",
      financialYearStartMonth: 4,
      createdBy: superAdminId,
    });
  for (const [name, rateBps] of [
    ["GST 5%", 500],
    ["GST 12%", 1200],
    ["GST 18%", 1800],
    ["GST 28%", 2800],
  ] as const) {
    const [existing] = await db
      .select({ id: schema.taxRates.id })
      .from(schema.taxRates)
      .where(eq(schema.taxRates.name, name));
    if (!existing)
      await db
        .insert(schema.taxRates)
        .values({ name, rateBps, activeFrom: "2020-04-01", createdBy: superAdminId });
  }
  const departmentIds = new Map<string, string>();
  for (const name of ["Leadership", "Client Success", "Finance", "Product", "Engineering", "People"]) {
    const [dept] = await db
      .insert(schema.departments)
      .values({ name, createdBy: superAdminId })
      .onConflictDoUpdate({ target: schema.departments.name, set: { name } })
      .returning();
    departmentIds.set(name, dept.id);
  }
  const designationIds = new Map<string, string>();
  for (const person of demoUsers) {
    const [designation] = await db
      .insert(schema.designations)
      .values({
        name: person.title,
        departmentId: departmentIds.get(person.department),
        createdBy: superAdminId,
      })
      .returning();
    designationIds.set(`${person.department}:${person.title}`, designation.id);
    const [existing] = await db
      .select({ id: schema.employees.id })
      .from(schema.employees)
      .where(eq(schema.employees.email, person.email));
    if (!existing)
      await db.insert(schema.employees).values({
        userId: userIds.get(person.email),
        employeeCode: `VLY-${String(demoUsers.indexOf(person) + 1).padStart(3, "0")}`,
        firstName: person.name.split(" ")[0]!,
        lastName: person.name.split(" ").slice(1).join(" "),
        email: person.email,
        departmentId: departmentIds.get(person.department),
        designationId: designation.id,
        status: "active",
        startDate: "2023-04-03",
        createdBy: superAdminId,
      });
  }
  for (const name of categories) {
    const [existing] = await db
      .select({ id: schema.expenseCategories.id })
      .from(schema.expenseCategories)
      .where(eq(schema.expenseCategories.name, name));
    if (!existing) await db.insert(schema.expenseCategories).values({ name, createdBy: superAdminId });
  }
  const owners = demoUsers.map((x) => userIds.get(x.email)!);
  const clientIds: { id: string; client: (typeof demoClients)[number] }[] = [];
  for (const [i, client] of demoClients.entries()) {
    const [existing] = await db
      .select({ id: schema.clients.id })
      .from(schema.clients)
      .where(eq(schema.clients.name, client.name));
    if (existing) clientIds.push({ id: existing.id, client });
    else {
      const [created] = await db
        .insert(schema.clients)
        .values({
          name: client.name,
          status: "active",
          industry: client.industry,
          gstin: client.gstin,
          pan: client.pan,
          ownerId: owners[(i + 1) % owners.length],
          email: `finance@${client.name
            .toLowerCase()
            .replace(/[^a-z]+/g, "")
            .slice(0, 12)}.example`,
          phone: `+91 98${String(12345670 + i).slice(-8)}`,
          billingAddress: `${client.city}, India`,
          createdBy: superAdminId,
        })
        .returning();
      clientIds.push({ id: created.id, client });
      await db.insert(schema.clientContacts).values({
        clientId: created.id,
        name: `${["Neha", "Vikram", "Pooja", "Karan", "Leela"][i]} ${["Sharma", "Desai", "Kapoor", "Reddy", "Menon"][i]}`,
        title: "Finance contact",
        email: `finance@${client.name
          .toLowerCase()
          .replace(/[^a-z]+/g, "")
          .slice(0, 12)}.example`,
        phone: `+91 97${String(76543210 - i).slice(-8)}`,
        isPrimary: true,
        createdBy: superAdminId,
      });
      await db.insert(schema.clientNotes).values({
        clientId: created.id,
        authorId: superAdminId,
        body: "Onboarded through the Vallyron sample workspace.",
        createdBy: superAdminId,
      });
    }
  }
  const categoryRows = await db
    .select({ id: schema.expenseCategories.id, name: schema.expenseCategories.name })
    .from(schema.expenseCategories);
  const categoryMap = new Map(categoryRows.map((x) => [x.name, x.id]));
  const now = new Date();
  for (let offset = 11; offset >= 0; offset--) {
    const monthDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const issueDate = `${year}-${String(month + 1).padStart(2, "0")}-05`;
    const dueDate = `${year}-${String(month + 1).padStart(2, "0")}-20`;
    for (const [i, { id: clientId, client }] of clientIds.entries()) {
      const monthTag = `${year}${String(month + 1).padStart(2, "0")}`;
      const invoiceNumber = `VLY-${monthTag}-${String(i + 1).padStart(3, "0")}`;
      const [existingInvoice] = await db
        .select({ id: schema.invoices.id })
        .from(schema.invoices)
        .where(eq(schema.invoices.invoiceNumber, invoiceNumber));
      if (!existingInvoice) {
        const basePaise = 7_500_000 + i * 1_150_000 + (month % 3) * 650_000;
        const taxBps = i % 2 === 0 ? 1800 : 1200;
        const tax = Math.round((basePaise * taxBps) / 10000);
        const total = basePaise + tax;
        const isCurrentMonth = offset === 0;
        const status = isCurrentMonth ? "sent" : month % 4 === i % 4 ? "partially_paid" : "paid";
        const paid = status === "paid" ? total : status === "partially_paid" ? Math.round(total * 0.55) : 0;
        const [invoice] = await db
          .insert(schema.invoices)
          .values({
            invoiceNumber,
            clientId,
            issueDate,
            dueDate,
            status,
            placeOfSupply: client.state,
            subtotalPaise: basePaise,
            taxPaise: tax,
            totalPaise: total,
            paidPaise: paid,
            issuedAt: new Date(`${issueDate}T10:00:00Z`),
            createdBy: superAdminId,
          })
          .returning();
        const [line] = await db
          .insert(schema.invoiceLineItems)
          .values({
            invoiceId: invoice.id,
            description: "Technology consulting and product engineering",
            quantityMilli: 1000,
            unitPricePaise: basePaise,
            taxRateBps: taxBps,
            lineTotalPaise: total,
            sortOrder: 0,
            createdBy: superAdminId,
          })
          .returning();
        if (client.state === "29") {
          await db.insert(schema.invoiceTaxes).values([
            {
              invoiceId: invoice.id,
              lineItemId: line.id,
              component: "CGST",
              rateBps: taxBps / 2,
              amountPaise: Math.floor(tax / 2),
              createdBy: superAdminId,
            },
            {
              invoiceId: invoice.id,
              lineItemId: line.id,
              component: "SGST",
              rateBps: taxBps / 2,
              amountPaise: tax - Math.floor(tax / 2),
              createdBy: superAdminId,
            },
          ]);
        } else
          await db.insert(schema.invoiceTaxes).values({
            invoiceId: invoice.id,
            lineItemId: line.id,
            component: "IGST",
            rateBps: taxBps,
            amountPaise: tax,
            createdBy: superAdminId,
          });
        if (paid > 0) {
          const [payment] = await db
            .insert(schema.payments)
            .values({
              clientId,
              receivedAt: `${year}-${String(month + 1).padStart(2, "0")}-18`,
              amountPaise: paid,
              allocatedPaise: paid,
              method: ["bank_transfer", "upi", "bank_transfer"][i % 3]!,
              reference: `RCPT-${monthTag}-${String(i + 1).padStart(3, "0")}`,
              createdBy: superAdminId,
            })
            .returning();
          await db.insert(schema.paymentAllocations).values({
            paymentId: payment.id,
            invoiceId: invoice.id,
            amountPaise: paid,
            createdBy: superAdminId,
          });
        }
      }
    }
    const expenseSpecs = [
      ["People & contractors", 31_500_000, "Monthly payroll and contractor invoices"],
      ["Cloud infrastructure", 4_850_000 + (month % 3) * 220_000, "Cloud hosting and data services"],
      ["Office rent", 5_200_000, "Bengaluru office lease"],
    ] as const;
    for (const [i, [category, amountPaise, description]] of expenseSpecs.entries()) {
      const expenseDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(9 + i * 8).padStart(2, "0")}`;
      const vendorName = ["Vallyron Payroll", "AWS India", "Indiranagar Workspaces"][i]!;
      const [exists] = await db
        .select({ id: schema.expenses.id })
        .from(schema.expenses)
        .where(
          and(
            eq(schema.expenses.description, `${description} · ${monthTagText(year, month)}`),
            eq(schema.expenses.incurredAt, expenseDate),
          ),
        );
      if (!exists)
        await db.insert(schema.expenses).values({
          categoryId: categoryMap.get(category)!,
          vendorName,
          incurredAt: expenseDate,
          description: `${description} · ${monthTagText(year, month)}`,
          amountPaise,
          status: "paid",
          createdBy: superAdminId,
        });
    }
  }
  console.log(
    `Seeded ${demoClients.length} clients, ${demoUsers.length} employees and up to 60 invoices with 12 months of expenses.`,
  );
}
function monthTagText(year: number, month: number) {
  return new Date(year, month, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
