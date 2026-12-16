import { Injectable } from "@nestjs/common";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@vallyron/db";

type Asset = typeof schema.fileAssets.$inferSelect;
type AccessModule = "clients" | "employees" | "expenses" | "invoices" | "reports";

@Injectable()
export class AssetAccessService {
  async getAuthorizedAsset(userId: string, assetId: string): Promise<Asset | undefined> {
    const [asset] = await db
      .select()
      .from(schema.fileAssets)
      .where(and(eq(schema.fileAssets.id, assetId), isNull(schema.fileAssets.deletedAt)))
      .limit(1);
    if (!asset) return undefined;

    const [clientDocument, employeeDocument, expense, report] = await Promise.all([
      db
        .select({ id: schema.clientDocuments.id })
        .from(schema.clientDocuments)
        .innerJoin(schema.clients, eq(schema.clients.id, schema.clientDocuments.clientId))
        .where(
          and(
            eq(schema.clientDocuments.assetId, assetId),
            isNull(schema.clientDocuments.deletedAt),
            eq(schema.clients.status, "active"),
            isNull(schema.clients.deletedAt),
          ),
        )
        .limit(1),
      db
        .select({ id: schema.employeeDocuments.id })
        .from(schema.employeeDocuments)
        .innerJoin(schema.employees, eq(schema.employees.id, schema.employeeDocuments.employeeId))
        .where(
          and(
            eq(schema.employeeDocuments.assetId, assetId),
            isNull(schema.employeeDocuments.deletedAt),
            eq(schema.employees.status, "active"),
            isNull(schema.employees.deletedAt),
          ),
        )
        .limit(1),
      db
        .select({ id: schema.expenses.id })
        .from(schema.expenses)
        .where(and(eq(schema.expenses.receiptAssetId, assetId), isNull(schema.expenses.deletedAt)))
        .limit(1),
      this.reportResourceIsLive(asset),
    ]);
    const resources = [
      clientDocument[0] ? ("clients" as const) : undefined,
      employeeDocument[0] ? ("employees" as const) : undefined,
      expense[0] ? ("expenses" as const) : undefined,
      report ? asset.accessModule : undefined,
    ].filter((module): module is AccessModule => Boolean(module));
    if (resources.length !== 1) return undefined;
    const action = report ? "export" : "view";
    return (await this.canAccessModule(userId, resources[0]!, action)) ? asset : undefined;
  }

  async canExportReportJob(userId: string, data: { kind?: unknown }) {
    const module: AccessModule | undefined = data.kind === "invoice" ? "invoices" : data.kind === "pnl" ? "reports" : undefined;
    return module ? this.canAccessModule(userId, module, "export") : false;
  }

  private async reportResourceIsLive(asset: Asset) {
    if (asset.accessModule !== "invoices" && asset.accessModule !== "reports") return false;
    if (asset.accessModule === "reports") return asset.accessResourceId === null;
    if (!asset.accessResourceId) return false;
    const [invoice] = await db
      .select({ id: schema.invoices.id })
      .from(schema.invoices)
      .where(and(eq(schema.invoices.id, asset.accessResourceId), isNull(schema.invoices.deletedAt)))
      .limit(1);
    return Boolean(invoice);
  }

  private async canAccessModule(userId: string, module: AccessModule, action: "view" | "export") {
    const access = await db
      .select({ role: schema.roles.key, module: schema.permissions.module, action: schema.permissions.action })
      .from(schema.userRoles)
      .innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId))
      .leftJoin(schema.rolePermissions, eq(schema.rolePermissions.roleId, schema.roles.id))
      .leftJoin(schema.permissions, eq(schema.permissions.id, schema.rolePermissions.permissionId))
      .where(and(eq(schema.userRoles.userId, userId), isNull(schema.roles.deletedAt)));
    return (
      access.some((row) => row.role === "super_admin") ||
      access.some((row) => row.module === module && row.action === action)
    );
  }
}
