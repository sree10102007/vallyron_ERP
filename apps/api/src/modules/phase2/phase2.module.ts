import { Controller, Get, Module, Param } from "@nestjs/common";
import { RequirePermission } from "../../common/access.guard.js";

function comingSoon(module: string) {
  return { data: { module, status: "coming_soon" as const } };
}

@Controller("attendance")
class AttendanceStubController {
  @Get() @RequirePermission("attendance", "view") list() {
    return comingSoon("attendance");
  }
}
@Controller("leave-requests")
class LeaveStubController {
  @Get() @RequirePermission("attendance", "view") list() {
    return comingSoon("leave");
  }
}
@Controller("payroll")
class PayrollStubController {
  @Get() @RequirePermission("payroll", "view") list() {
    return comingSoon("payroll");
  }
}
@Controller("vendors")
class VendorsStubController {
  @Get() @RequirePermission("vendors", "view") list() {
    return comingSoon("vendors");
  }
}
@Controller("purchase-orders")
class PurchaseOrdersStubController {
  @Get() @RequirePermission("vendors", "view") list() {
    return comingSoon("purchase-orders");
  }
}
@Controller("inventory")
class InventoryStubController {
  @Get() @RequirePermission("inventory", "view") list() {
    return comingSoon("inventory");
  }
}
@Controller("quotations")
class QuotationsStubController {
  @Get() @RequirePermission("quotations", "view") list() {
    return comingSoon("quotations");
  }
}
@Controller("reports")
class ReportsStubController {
  @Get() @RequirePermission("reports", "view") list() {
    return comingSoon("reports");
  }
}
@Controller("notifications")
class NotificationsStubController {
  @Get() @RequirePermission("notifications", "view") list() {
    return comingSoon("notifications");
  }
}

@Module({
  controllers: [
    AttendanceStubController,
    LeaveStubController,
    PayrollStubController,
    VendorsStubController,
    PurchaseOrdersStubController,
    InventoryStubController,
    QuotationsStubController,
    ReportsStubController,
    NotificationsStubController,
  ],
})
export class Phase2Module {}
