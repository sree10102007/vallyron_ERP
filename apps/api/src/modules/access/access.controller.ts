import {
  BadRequestException,
  Body,
  Controller,
  Inject,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  createRoleSchema,
  createUserSchema,
  paginationSchema,
  updateRolePermissionsSchema,
  updateUserRolesSchema,
} from "@vallyron/shared";
import type { Request } from "express";
import { z } from "zod";
import { Public, RequirePermission } from "../../common/access.guard.js";
import { AccessService } from "./access.service.js";
type UserRequest = Request & { userId: string };
@Controller()
export class AccessController {
  constructor(@Inject(AccessService) private readonly access: AccessService) {}
  @Post("invitations") @RequirePermission("users", "create") createInvitation(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    const input = z.object({ name: z.string().trim().min(2).max(150), email: z.string().trim().email().max(254) }).parse(body);
    return this.access.createInvitation(input, req.userId);
  }
  @Get("invitations/:token") @Public() invitation(@Param("token") token: string) {
    return this.access.invitation(token);
  }
  @Post("invitations/:token/accept") acceptInvitation(@Param("token") token: string, @Req() req: UserRequest) {
    return this.access.acceptInvitation(token, req.userId);
  }
  @Patch("profile/theme") updateTheme(@Body() body: unknown, @Req() req: UserRequest) {
    const theme = (body as { theme?: unknown })?.theme;
    if (theme !== "light" && theme !== "dark" && theme !== "system")
      throw new BadRequestException({
        error: { code: "INVALID_THEME", message: "Theme must be light, dark or system" },
      });
    return this.access.updateTheme(req.userId, theme);
  }
  @Get("users") @RequirePermission("users", "view") users(@Query() query: Record<string, unknown>) {
    const q = paginationSchema.parse(query);
    return this.access.users(q.page, q.pageSize, q.search);
  }
  @Post("users") @RequirePermission("users", "create") createUser(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.access.createUser(createUserSchema.parse(body), req.userId);
  }
  @Patch("users/:id/roles") @RequirePermission("roles", "edit") setUserRoles(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.access.setUserRoles(id, updateUserRolesSchema.parse(body).roleIds, req.userId);
  }
  @Patch("users/:id/status") @RequirePermission("users", "edit") setUserStatus(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    const status = (body as { status?: unknown })?.status;
    if (status !== "active" && status !== "disabled")
      throw new BadRequestException({
        error: { code: "INVALID_STATUS", message: "Status must be active or disabled" },
      });
    return this.access.setStatus(id, status, req.userId);
  }
  @Get("roles") @RequirePermission("roles", "view") roles() {
    return this.access.roles();
  }
  @Post("roles") @RequirePermission("roles", "create") createRole(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.access.createRole(createRoleSchema.parse(body), req.userId);
  }
  @Patch("roles/:id/permissions") @RequirePermission("roles", "edit") updateRole(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.access.updateRole(id, updateRolePermissionsSchema.parse(body), req.userId);
  }
  @Delete("roles/:id") @RequirePermission("roles", "delete") deleteRole(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    return this.access.deleteRole(id, req.userId);
  }
  @Get("audit") @RequirePermission("audit", "view") audit(@Query() query: Record<string, unknown>) {
    const q = paginationSchema.parse(query);
    return this.access.audit(q.page, q.pageSize, typeof query.module === "string" ? query.module : undefined);
  }
}
