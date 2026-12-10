import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Post, Put, Req } from "@nestjs/common";
import { createTaxRateSchema, updateCompanySchema } from "@vallyron/shared";
import type { Request } from "express";
import { RequirePermission } from "../../common/access.guard.js";
import { SettingsService } from "./settings.service.js";
type UserRequest = Request & { userId: string };
@Controller("settings")
export class SettingsController {
  constructor(@Inject(SettingsService) private readonly settings: SettingsService) {}
  @Get("company") @RequirePermission("settings", "view") company() {
    return this.settings.company();
  }
  @Put("company") @RequirePermission("settings", "edit") updateCompany(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.settings.updateCompany(updateCompanySchema.parse(body), req.userId);
  }
  @Get("tax-rates") @RequirePermission("settings", "view") taxRates() {
    return this.settings.taxRates();
  }
  @Post("tax-rates") @RequirePermission("settings", "create") createTaxRate(
    @Body() body: unknown,
    @Req() req: UserRequest,
  ) {
    return this.settings.createTaxRate(createTaxRateSchema.parse(body), req.userId);
  }
  @Delete("tax-rates/:id") @RequirePermission("settings", "delete") removeTaxRate(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    return this.settings.removeTaxRate(id, req.userId);
  }
}
