import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { auth } from "@/lib/auth";
import { getUserAccess, getUserTheme } from "@vallyron/db";
import { PermissionProvider } from "@/lib/permissions";
export default async function ErpLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const [access, theme] = await Promise.all([getUserAccess(session.user.id), getUserTheme(session.user.id)]);
  return (
    <PermissionProvider
      value={{
        roles: [...new Set(access.map((x) => x.role))],
        permissions: access.flatMap((x) => (x.module && x.action ? [`${x.module}:${x.action}`] : [])),
      }}
    >
      <AppShell user={{ name: session.user.name, email: session.user.email, theme }}>{children}</AppShell>
    </PermissionProvider>
  );
}
