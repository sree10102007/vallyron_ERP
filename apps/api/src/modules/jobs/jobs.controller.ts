import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { createReadStream } from "node:fs";
import { resolve } from "node:path";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@vallyron/db";
import { reportQueue } from "./queues.js";
type UserRequest = Request & { userId: string };
@Controller()
export class JobsController {
  @Get("jobs/:id") async status(@Param("id") id: string, @Req() req: UserRequest) {
    const job = await reportQueue.getJob(id);
    if (!job) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Job not found" } });
    if (job.data.actorId !== req.userId)
      throw new UnauthorizedException({
        error: { code: "FORBIDDEN", message: "This job belongs to another user" },
      });
    const state = await job.getState();
    return {
      data: {
        id: job.id,
        state,
        assetId: state === "completed" ? job.returnvalue?.assetId : null,
        failedReason: state === "failed" ? job.failedReason : null,
      },
    };
  }
  @Get("files/:id") async file(
    @Param("id") id: string,
    @Req() req: UserRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const [asset] = await db
      .select()
      .from(schema.fileAssets)
      .where(and(eq(schema.fileAssets.id, id), isNull(schema.fileAssets.deletedAt)))
      .limit(1);
    if (!asset) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "File not found" } });
    if (asset.uploadedBy !== req.userId) {
      const [linkedExpense] = await db
        .select({ id: schema.expenses.id })
        .from(schema.expenses)
        .where(and(eq(schema.expenses.receiptAssetId, id), isNull(schema.expenses.deletedAt)))
        .limit(1);
      const access = await db
        .select({
          role: schema.roles.key,
          module: schema.permissions.module,
          action: schema.permissions.action,
        })
        .from(schema.userRoles)
        .innerJoin(schema.roles, eq(schema.userRoles.roleId, schema.roles.id))
        .leftJoin(schema.rolePermissions, eq(schema.rolePermissions.roleId, schema.roles.id))
        .leftJoin(schema.permissions, eq(schema.rolePermissions.permissionId, schema.permissions.id))
        .where(eq(schema.userRoles.userId, req.userId));
      const allowed =
        access.some((row) => row.role === "super_admin") ||
        (linkedExpense && access.some((row) => row.module === "expenses" && row.action === "view"));
      if (!allowed)
        throw new UnauthorizedException({
          error: { code: "FORBIDDEN", message: "This file belongs to another user" },
        });
    }
    const root = resolve(process.env.UPLOAD_DIR ?? "./storage");
    const target = resolve(root, asset.storageKey);
    if (!target.startsWith(`${root}\\`) && !target.startsWith(`${root}/`))
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "File not found" } });
    res.set({
      "Content-Type": asset.mimeType,
      "Content-Disposition": `attachment; filename="${asset.filename.replaceAll('"', "")}"`,
    });
    return new StreamableFile(createReadStream(target));
  }
}
