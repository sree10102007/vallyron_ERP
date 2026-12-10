import { Controller, Get, Inject, Query } from "@nestjs/common";
import { DashboardService } from "./dashboard.service.js";
import { RequirePermission } from "../../common/access.guard.js";

@Controller("dashboard")
export class DashboardController {
  constructor(@Inject(DashboardService) private readonly dashboard: DashboardService) {}
  @Get("overview")
  @RequirePermission("dashboard", "view")
  overview(@Query("from") from: string, @Query("to") to: string) {
    const end = to ? new Date(to) : new Date();
    const start = from ? new Date(from) : new Date(end.getFullYear(), end.getMonth(), 1);
    return this.dashboard.overview(start, end);
  }
}
