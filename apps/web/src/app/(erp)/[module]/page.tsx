import { ComingSoonPage } from "@/components/coming-soon";
const titles: Record<string, string> = {
  projects: "Projects & tasks",
  attendance: "Attendance & leave",
  payroll: "Payroll",
  vendors: "Vendors & purchasing",
  inventory: "Inventory & assets",
  quotations: "Quotations",
  reports: "Reports center",
  notifications: "Notifications",
};
export default async function ModuleStub({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  return <ComingSoonPage title={titles[module] ?? "Page not found"} />;
}
