import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, count, desc, eq, gt, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { db, schema } from "@vallyron/db";
import type { CreateRoleInput, CreateUserInput, Permission } from "@vallyron/shared";
import { auth } from "../auth/auth.js";

@Injectable()
export class AccessService {
  async createInvitation(input: { name: string; email: string }, actorId: string) {
    const email = input.email.trim().toLowerCase();
    const [existing] = await db.select({ id: schema.users.id }).from(schema.users).where(ilike(schema.users.email, email)).limit(1);
    if (existing) throw new BadRequestException("An account already exists for that email");
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.insert(schema.invitations).values({ name: input.name.trim(), email, tokenHash, expiresAt, createdBy: actorId });
    const baseUrl = (process.env.WEB_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
    return { data: { name: input.name.trim(), email, url: `${baseUrl}/join/${token}`, expiresAt } };
  }

  async invitation(token: string) {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const [invite] = await db.select({ name: schema.invitations.name, email: schema.invitations.email, expiresAt: schema.invitations.expiresAt })
      .from(schema.invitations)
      .where(and(eq(schema.invitations.tokenHash, tokenHash), isNull(schema.invitations.acceptedAt), gt(schema.invitations.expiresAt, new Date())))
      .limit(1);
    if (!invite) throw new NotFoundException("This invitation link is invalid or has expired");
    return { data: invite };
  }

  async acceptInvitation(token: string, userId: string) {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const [invite] = await db.select().from(schema.invitations)
      .where(and(eq(schema.invitations.tokenHash, tokenHash), isNull(schema.invitations.acceptedAt), gt(schema.invitations.expiresAt, new Date())))
      .limit(1);
    if (!invite) throw new NotFoundException("This invitation link is invalid or has expired");
    const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
    if (!user || user.email.toLowerCase() !== invite.email.toLowerCase()) throw new BadRequestException("Sign up with the email address this invitation was sent to");
    const [memberRole] = await db.select({ id: schema.roles.id }).from(schema.roles).where(eq(schema.roles.key, "employee")).limit(1);
    if (!memberRole) throw new BadRequestException("The team member access role is not configured");
    const now = new Date();
    await db.transaction(async (tx) => {
      const [employee] = await tx.select({ id: schema.employees.id }).from(schema.employees).where(eq(schema.employees.userId, userId)).limit(1);
      if (!employee) {
        const [firstName, ...last] = invite.name.trim().split(/\s+/);
        await tx.insert(schema.employees).values({
          userId,
          employeeCode: `VLY-${userId.replaceAll("-", "").slice(0, 12).toUpperCase()}`,
          firstName: firstName || invite.name,
          lastName: last.join(" "),
          email: invite.email,
          status: "active",
          startDate: now.toISOString().slice(0, 10),
          createdBy: userId,
        });
      }
      await tx.delete(schema.userRoles).where(eq(schema.userRoles.userId, userId));
      await tx.insert(schema.userRoles).values({ userId, roleId: memberRole.id });
      await tx.update(schema.users).set({ status: "active", themePreference: "dark", updatedAt: now }).where(eq(schema.users.id, userId));
      await tx.update(schema.invitations).set({ acceptedAt: now, updatedAt: now }).where(eq(schema.invitations.id, invite.id));
    });
    return { data: { success: true } };
  }

  async updateTheme(id: string, theme: "light" | "dark" | "system") {
    const [user] = await db
      .update(schema.users)
      .set({ themePreference: theme, updatedAt: new Date() })
      .where(eq(schema.users.id, id))
      .returning({ id: schema.users.id, themePreference: schema.users.themePreference });
    return { data: user };
  }
  async users(page: number, pageSize: number, search?: string) {
    const where = and(
      isNull(schema.users.deletedAt),
      search
        ? or(
            ilike(schema.users.name, `%${search}%`),
            sql`${schema.users.id}::text ILIKE ${`%${search}%`}`,
          )
        : undefined,
    );
    const [users, [{ total }]] = await Promise.all([
      db
        .select({
          id: schema.users.id,
          name: schema.users.name,
          status: schema.users.status,
          createdAt: schema.users.createdAt,
        })
      .from(schema.users)
        .where(where)
        .orderBy(desc(schema.users.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ total: count() }).from(schema.users).where(where),
    ]);
    const userIds = users.map((user) => user.id);
    const roleRows = userIds.length
      ? await db
          .select({
            userId: schema.userRoles.userId,
            id: schema.roles.id,
            key: schema.roles.key,
            name: schema.roles.name,
          })
          .from(schema.userRoles)
          .innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId))
          .where(inArray(schema.userRoles.userId, userIds))
      : [];
    const rolesByUser = new Map<string, { id: string; key: string; name: string }[]>();
    for (const role of roleRows) {
      const roles = rolesByUser.get(role.userId) ?? [];
      roles.push({ id: role.id, key: role.key, name: role.name });
      rolesByUser.set(role.userId, roles);
    }
    return {
      data: users.map((user) => ({ ...user, roles: rolesByUser.get(user.id) ?? [] })),
      meta: { page, pageSize, total },
    };
  }
  async createUser(input: CreateUserInput, actorId: string) {
    const [role] = await db
      .select()
      .from(schema.roles)
      .where(and(eq(schema.roles.id, input.roleId), isNull(schema.roles.deletedAt)))
      .limit(1);
    if (!role)
      throw new BadRequestException({ error: { code: "INVALID_ROLE", message: "Choose a valid role" } });
    if (role.key === "super_admin")
      throw new BadRequestException({
        error: {
          code: "INVALID_ROLE",
          message: "Super Admin access can only be granted from role management",
        },
      });
    const tempPassword = randomBytes(24).toString("base64url");
    let result;
    try {
      result = await auth.api.signUpEmail({
        body: { name: input.name, email: input.email, password: tempPassword },
      });
    } catch {
      throw new BadRequestException({
        error: { code: "EMAIL_EXISTS", message: "An account already exists for that email" },
      });
    }
    if (!result.user)
      throw new BadRequestException({
        error: { code: "USER_CREATE_FAILED", message: "Could not create the account" },
      });
    await db.transaction(async (tx) => {
      await tx.update(schema.users).set({ status: "invited" }).where(eq(schema.users.id, result.user.id));
      await tx
        .insert(schema.userRoles)
        .values({ userId: result.user.id, roleId: role.id })
        .onConflictDoNothing();
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "users",
        action: "create",
        recordId: result.user.id,
        summary: `Invited ${input.name} as ${role.name}`,
        after: { email: input.email, role: role.key },
      });
    });
    return {
      data: {
        id: result.user.id,
        name: input.name,
        email: input.email,
        role: role.name,
        initialPassword: tempPassword,
      },
    };
  }
  async setUserRoles(id: string, roleIds: string[], actorId: string) {
    const [user] = await db
      .select()
      .from(schema.users)
      .where(and(eq(schema.users.id, id), isNull(schema.users.deletedAt)))
      .limit(1);
    if (!user) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "User not found" } });
    const roleRows = await db
      .select()
      .from(schema.roles)
      .where(
        and(
          isNull(schema.roles.deletedAt),
          sql`${schema.roles.id} in (${sql.join(
            roleIds.map((x) => sql`${x}::uuid`),
            sql`, `,
          )})`,
        ),
      );
    if (roleRows.length !== new Set(roleIds).size)
      throw new BadRequestException({
        error: { code: "INVALID_ROLE", message: "One or more roles are invalid" },
      });
    const oldRoles = await db
      .select({ key: schema.roles.key })
      .from(schema.userRoles)
      .innerJoin(schema.roles, eq(schema.userRoles.roleId, schema.roles.id))
      .where(eq(schema.userRoles.userId, id));
    if (oldRoles.some((x) => x.key === "super_admin") && !roleRows.some((x) => x.key === "super_admin")) {
      const roots = await db
        .select({ count: sql<number>`count(*)` })
        .from(schema.userRoles)
        .innerJoin(schema.roles, eq(schema.userRoles.roleId, schema.roles.id))
        .where(eq(schema.roles.key, "super_admin"));
      if (Number(roots[0]?.count ?? 0) <= 1)
        throw new BadRequestException({
          error: { code: "LAST_SUPER_ADMIN", message: "At least one Super Admin account must remain" },
        });
    }
    await db.transaction(async (tx) => {
      await tx.delete(schema.userRoles).where(eq(schema.userRoles.userId, id));
      if (roleRows.length)
        await tx.insert(schema.userRoles).values(roleRows.map((role) => ({ userId: id, roleId: role.id })));
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "users",
        action: "edit",
        recordId: id,
        summary: `Changed access roles for ${user.name}`,
        before: { roles: oldRoles },
        after: { roles: roleRows.map((x) => x.key) },
      });
    });
    return { data: { id, roles: roleRows.map((x) => ({ id: x.id, key: x.key, name: x.name })) } };
  }
  async setStatus(id: string, status: "active" | "disabled", actorId: string) {
    const [before] = await db
      .select()
      .from(schema.users)
      .where(and(eq(schema.users.id, id), isNull(schema.users.deletedAt)))
      .limit(1);
    if (!before) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "User not found" } });
    if (before.id === actorId && status === "disabled")
      throw new BadRequestException({
        error: { code: "SELF_DISABLE", message: "You can’t disable your own account" },
      });
    if (status === "disabled") {
      const root = await db
        .select({ key: schema.roles.key })
        .from(schema.userRoles)
        .innerJoin(schema.roles, eq(schema.userRoles.roleId, schema.roles.id))
        .where(eq(schema.userRoles.userId, id));
      if (root.some((x) => x.key === "super_admin")) {
        const count = await db
          .select({ count: sql<number>`count(*)` })
          .from(schema.userRoles)
          .innerJoin(schema.roles, eq(schema.userRoles.roleId, schema.roles.id))
          .where(eq(schema.roles.key, "super_admin"));
        if (Number(count[0]?.count ?? 0) <= 1)
          throw new BadRequestException({
            error: { code: "LAST_SUPER_ADMIN", message: "At least one Super Admin account must remain" },
          });
      }
    }
    const [user] = await db
      .update(schema.users)
      .set({ status, updatedAt: new Date() })
      .where(eq(schema.users.id, id))
      .returning();
    if (status === "disabled") await db.delete(schema.authSessions).where(eq(schema.authSessions.userId, id));
    await db.insert(schema.auditLogs).values({
      actorId,
      module: "users",
      action: "edit",
      recordId: id,
      summary: `${status === "disabled" ? "Disabled" : "Reactivated"} ${user.name}`,
      before: { status: before.status },
      after: { status },
    });
    return { data: { id, status } };
  }
  async roles() {
    const rows = await db
      .select({
        id: schema.roles.id,
        key: schema.roles.key,
        name: schema.roles.name,
        description: schema.roles.description,
        isSystem: schema.roles.isSystem,
        permissionModule: schema.permissions.module,
        permissionAction: schema.permissions.action,
      })
      .from(schema.roles)
      .leftJoin(schema.rolePermissions, eq(schema.rolePermissions.roleId, schema.roles.id))
      .leftJoin(schema.permissions, eq(schema.permissions.id, schema.rolePermissions.permissionId))
      .where(isNull(schema.roles.deletedAt))
      .orderBy(schema.roles.name);
    const map = new Map<
      string,
      {
        id: string;
        key: string;
        name: string;
        description: string | null;
        isSystem: boolean;
        permissions: Permission[];
      }
    >();
    for (const row of rows) {
      const item = map.get(row.id) ?? {
        id: row.id,
        key: row.key,
        name: row.name,
        description: row.description,
        isSystem: row.isSystem,
        permissions: [],
      };
      if (row.permissionModule && row.permissionAction)
        item.permissions.push({
          module: row.permissionModule as Permission["module"],
          action: row.permissionAction as Permission["action"],
        });
      map.set(row.id, item);
    }
    return { data: [...map.values()] };
  }
  async createRole(input: CreateRoleInput, actorId: string) {
    return db.transaction(async (tx) => {
      const [role] = await tx
        .insert(schema.roles)
        .values({ key: input.key, name: input.name, description: input.description, createdBy: actorId })
        .returning();
      for (const permission of input.permissions) {
        const [row] = await tx
          .select()
          .from(schema.permissions)
          .where(
            and(
              eq(schema.permissions.module, permission.module),
              eq(schema.permissions.action, permission.action),
            ),
          )
          .limit(1);
        if (row)
          await tx
            .insert(schema.rolePermissions)
            .values({ roleId: role.id, permissionId: row.id })
            .onConflictDoNothing();
      }
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "roles",
        action: "create",
        recordId: role.id,
        summary: `Created role ${role.name}`,
        after: input,
      });
      return { data: role };
    });
  }
  async updateRole(id: string, input: { permissions: Permission[] }, actorId: string) {
    const [role] = await db
      .select()
      .from(schema.roles)
      .where(and(eq(schema.roles.id, id), isNull(schema.roles.deletedAt)))
      .limit(1);
    if (!role) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Role not found" } });
    if (role.key === "super_admin")
      throw new BadRequestException({
        error: { code: "LOCKED_ROLE", message: "Super Admin permissions can’t be reduced" },
      });
    const previous = await db
      .select({ module: schema.permissions.module, action: schema.permissions.action })
      .from(schema.rolePermissions)
      .innerJoin(schema.permissions, eq(schema.rolePermissions.permissionId, schema.permissions.id))
      .where(eq(schema.rolePermissions.roleId, id));
    await db.transaction(async (tx) => {
      await tx.delete(schema.rolePermissions).where(eq(schema.rolePermissions.roleId, id));
      for (const permission of input.permissions) {
        const [row] = await tx
          .select()
          .from(schema.permissions)
          .where(
            and(
              eq(schema.permissions.module, permission.module),
              eq(schema.permissions.action, permission.action),
            ),
          )
          .limit(1);
        if (row)
          await tx
            .insert(schema.rolePermissions)
            .values({ roleId: id, permissionId: row.id })
            .onConflictDoNothing();
      }
      await tx.insert(schema.auditLogs).values({
        actorId,
        module: "roles",
        action: "edit",
        recordId: id,
        summary: `Updated access for ${role.name}`,
        before: { permissions: previous },
        after: { permissions: input.permissions },
      });
    });
    return { data: { id, permissions: input.permissions } };
  }
  async deleteRole(id: string, actorId: string) {
    const [role] = await db
      .select()
      .from(schema.roles)
      .where(and(eq(schema.roles.id, id), isNull(schema.roles.deletedAt)))
      .limit(1);
    if (!role) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Role not found" } });
    if (role.isSystem)
      throw new BadRequestException({
        error: { code: "LOCKED_ROLE", message: "System roles can’t be deleted" },
      });
    const [assigned] = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.userRoles)
      .where(eq(schema.userRoles.roleId, id));
    if (Number(assigned?.count ?? 0) > 0)
      throw new BadRequestException({
        error: { code: "ROLE_IN_USE", message: "Remove this role from its users before archiving it" },
      });
    await db
      .update(schema.roles)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.roles.id, id));
    await db.insert(schema.auditLogs).values({
      actorId,
      module: "roles",
      action: "delete",
      recordId: id,
      summary: `Archived role ${role.name}`,
      before: role,
    });
    return { data: { id, deleted: true } };
  }
  async audit(page: number, pageSize: number, module?: string) {
    const where = module ? eq(schema.auditLogs.module, module) : undefined;
    const [data, count] = await Promise.all([
      db
        .select({
          id: schema.auditLogs.id,
          actorId: schema.auditLogs.actorId,
          actorName: schema.users.name,
          action: schema.auditLogs.action,
          module: schema.auditLogs.module,
          recordId: schema.auditLogs.recordId,
          summary: schema.auditLogs.summary,
          createdAt: schema.auditLogs.createdAt,
          before: schema.auditLogs.before,
          after: schema.auditLogs.after,
        })
        .from(schema.auditLogs)
        .leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId))
        .where(where)
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({ total: sql<number>`count(*)` })
        .from(schema.auditLogs)
        .where(where),
    ]);
    return { data, meta: { page, pageSize, total: Number(count[0]?.total ?? 0) } };
  }
}
