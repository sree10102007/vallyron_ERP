import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getWebSession } from "@/lib/auth";
import { getUserAccess, getUserTheme } from "@vallyron/db";
import { PermissionProvider } from "@/lib/permissions";
export default async function ErpLayout({ children }: { children: React.ReactNode }) {
  const session = await getWebSession();
  if (!session) redirect("/login");
  const [access, theme] = await Promise.all([getUserAccess(session.user.id), getUserTheme(session.user.id)]);
  return (
    <PermissionProvider
      value={{
        roles: [...new Set(access.map((x) => x.role))],
        permissions: access.flatMap((x) => (x.module && x.action ? [`${x.module}:${x.action}`] : [])),
      }}
    >
      <AppShell user={{ id: session.user.id, name: session.user.name, theme }}>{children}</AppShell>
    </PermissionProvider>
  );
}
