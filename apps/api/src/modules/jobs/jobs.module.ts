import { Module } from "@nestjs/common";
import { AssetAccessService } from "../../common/asset-access.service.js";
import { JobsController } from "./jobs.controller.js";
@Module({ controllers: [JobsController], providers: [AssetAccessService] })
export class JobsModule {}
