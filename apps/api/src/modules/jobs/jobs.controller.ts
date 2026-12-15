import {
  Controller,
  Get,
  NotFoundException,
  Inject,
  Param,
  ParseUUIDPipe,
  Req,
  Res,
  StreamableFile,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { reportQueue } from "./queues.js";
import { AssetAccessService } from "../../common/asset-access.service.js";
type UserRequest = Request & { userId: string };
@Controller()
export class JobsController {
  constructor(@Inject(AssetAccessService) private readonly assets: AssetAccessService) {}
  @Get("jobs/:id") async status(@Param("id") id: string, @Req() req: UserRequest) {
    const job = await reportQueue.getJob(id);
    if (!job) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Job not found" } });
    if (job.data.actorId !== req.userId || !(await this.assets.canExportReportJob(req.userId, job.data)))
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "Job not found" } });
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
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const asset = await this.assets.getAuthorizedAsset(req.userId, id);
    if (!asset) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "File not found" } });
    const root = resolve(process.env.UPLOAD_DIR ?? "./storage");
    if (isAbsolute(asset.storageKey))
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "File not found" } });
    const target = resolve(root, asset.storageKey);
    const [realRoot, realTarget] = await Promise.all([
      realpath(root).catch(() => undefined),
      realpath(target).catch(() => undefined),
    ]);
    if (!realRoot || !realTarget) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "File not found" } });
    const relativeTarget = relative(realRoot, realTarget);
    if (
      relativeTarget === "" ||
      relativeTarget === ".." ||
      relativeTarget.startsWith(`..${sep}`) ||
      isAbsolute(relativeTarget)
    )
      throw new NotFoundException({ error: { code: "NOT_FOUND", message: "File not found" } });
    const file = await stat(target).catch(() => undefined);
    if (!file?.isFile()) throw new NotFoundException({ error: { code: "NOT_FOUND", message: "File not found" } });
    res.set({
      "Content-Type": asset.mimeType,
      "Content-Disposition": `attachment; filename="${asset.filename.replaceAll('"', "")}"`,
    });
    return new StreamableFile(createReadStream(target));
  }
}
