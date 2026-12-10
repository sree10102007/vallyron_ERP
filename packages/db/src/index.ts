import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema.js";

declare const process: { env: Record<string, string | undefined> };
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required");
const client = postgres(connectionString, { max: 10, idle_timeout: 20, connect_timeout: 10 });
export const db = drizzle(client, { schema });
export type Database = typeof db;
export { schema };
export async function getUserAccess(userId: string) {
  const { eq } = await import("drizzle-orm");
  return db
    .select({ role: schema.roles.key, module: schema.permissions.module, action: schema.permissions.action })
    .from(schema.userRoles)
    .innerJoin(schema.roles, eq(schema.userRoles.roleId, schema.roles.id))
    .leftJoin(schema.rolePermissions, eq(schema.rolePermissions.roleId, schema.roles.id))
    .leftJoin(schema.permissions, eq(schema.rolePermissions.permissionId, schema.permissions.id))
    .where(eq(schema.userRoles.userId, userId));
}
export async function getUserTheme(userId: string) {
  const { eq } = await import("drizzle-orm");
  const [user] = await db
    .select({ themePreference: schema.users.themePreference })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1);
  return user?.themePreference ?? "system";
}
