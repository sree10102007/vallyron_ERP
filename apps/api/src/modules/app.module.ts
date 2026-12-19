import { Controller, Get, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { AccessGuard, Public } from "../common/access.guard.js";
import { DashboardModule } from "./dashboard/dashboard.module.js";
import { ClientsModule } from "./clients/clients.module.js";
import { EmployeesModule } from "./employees/employees.module.js";
import { FinanceModule } from "./finance/finance.module.js";
import { AccessModule } from "./access/access.module.js";
import { SettingsModule } from "./settings/settings.module.js";
import { JobsModule } from "./jobs/jobs.module.js";
import { RealtimeInterceptor } from "../common/realtime.interceptor.js";
import { ApiExceptionFilter } from "../common/api-exception.filter.js";
import { Phase2Module } from "./phase2/phase2.module.js";
import { WorkModule } from "./work/work.module.js";
import { TeamsModule } from "./teams/teams.module.js";

@Controller("health")
class HealthController {
  @Get()
  @Public()
  health() {
    return { data: { status: "ok", service: "vallyron-api", timestamp: new Date().toISOString() } };
  }
}

@Module({
  imports: [
    DashboardModule,
    ClientsModule,
    EmployeesModule,
    FinanceModule,
    AccessModule,
    SettingsModule,
    JobsModule,
    Phase2Module,
    WorkModule,
    TeamsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_INTERCEPTOR, useClass: RealtimeInterceptor },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
