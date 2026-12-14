import { Phase2Workspace } from "@/components/phase2-workspace";
const modules = new Set(["attendance", "payroll", "vendors", "inventory", "quotations", "reports", "notifications"]);
export default async function ModuleStub({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  return modules.has(module) ? <Phase2Workspace module={module} /> : <main className="p-8 text-sm">Page not found.</main>;
}
