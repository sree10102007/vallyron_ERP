import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { fromNodeHeaders } from "better-auth/node";
import { and, eq, isNull } from "drizzle-orm";
import type { Request } from "express";
import { db, schema } from "@vallyron/db";
import { auth } from "../modules/auth/auth.js";

type Rule = { module: string; action: string };
export const IS_PUBLIC = "isPublic";
export const PERMISSION = "permission";
export const Public = () => SetMetadata(IS_PUBLIC, true);
export const RequirePermission = (module: string, action: string) =>
  SetMetadata(PERMISSION, { module, action } satisfies Rule);
type AuthenticatedRequest = Request & { userId?: string };

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]))
      return true;
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session)
      throw new UnauthorizedException({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue" } });
    const [user] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(
          eq(schema.users.id, session.user.id),
          eq(schema.users.status, "active"),
          isNull(schema.users.deletedAt),
        ),
      )
      .limit(1);
    if (!user)
      throw new UnauthorizedException({
        error: { code: "ACCOUNT_INACTIVE", message: "This account is no longer active" },
      });
    req.userId = session.user.id;
    const rule = this.reflector.getAllAndOverride<Rule>(PERMISSION, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rule) return true;
    const rows = await db
      .select({
        role: schema.roles.key,
        module: schema.permissions.module,
        action: schema.permissions.action,
      })
      .from(schema.userRoles)
      .innerJoin(schema.roles, eq(schema.userRoles.roleId, schema.roles.id))
      .leftJoin(schema.rolePermissions, eq(schema.rolePermissions.roleId, schema.roles.id))
      .leftJoin(schema.permissions, eq(schema.rolePermissions.permissionId, schema.permissions.id))
      .where(and(eq(schema.userRoles.userId, session.user.id)));
    if (
      rows.some((row) => row.role === "super_admin") ||
      rows.some((row) => row.module === rule.module && row.action === rule.action)
    )
      return true;
    throw new ForbiddenException({
      error: { code: "FORBIDDEN", message: "You do not have permission to perform this action" },
    });
  }
}
