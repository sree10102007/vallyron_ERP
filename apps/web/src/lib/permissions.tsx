"use client";
import { createContext, useContext } from "react";
type PermissionContextValue = { roles: string[]; permissions: string[] };
const PermissionContext = createContext<PermissionContextValue>({ roles: [], permissions: [] });
export function PermissionProvider({
  value,
  children,
}: {
  value: PermissionContextValue;
  children: React.ReactNode;
}) {
  return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>;
}
export function usePermission(module: string, action: string) {
  const value = useContext(PermissionContext);
  return value.roles.includes("super_admin") || value.permissions.includes(`${module}:${action}`);
}
export function usePermissions() {
  return useContext(PermissionContext);
}
