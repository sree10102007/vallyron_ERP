import { Server } from "socket.io";
import { fromNodeHeaders } from "better-auth/node";
import { and, eq, isNull } from "drizzle-orm";
import { modules } from "@vallyron/shared";
import { db, getUserAccess, schema } from "@vallyron/db";
import { auth } from "./modules/auth/auth.js";

let realtime: Server | undefined;
export function initializeRealtime(httpServer: unknown, origin: string) {
  realtime = new Server(httpServer as never, { cors: { origin, credentials: true } });
  realtime.use(async (socket, next) => {
    try {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(socket.request.headers) });
      if (!session) return next(new Error("Unauthorized"));
      const [user] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(
          and(
            eq(schema.users.id, session.user.id),
            eq(schema.users.status, "active"),
            isNull(schema.users.deletedAt),
          ),
        )
        .limit(1);
      if (!user) return next(new Error("Unauthorized"));
      socket.data.userId = session.user.id;
      const access = await getUserAccess(session.user.id);
      const isRoot = access.some((item) => item.role === "super_admin");
      const allowed = isRoot
        ? modules
        : [
            ...new Set(
              access.filter((item) => item.action === "view" && item.module).map((item) => item.module!),
            ),
          ];
      socket.data.allowedModules = allowed;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });
  realtime.on("connection", (socket) => {
    for (const module of socket.data.allowedModules as string[]) socket.join(`module:${module}`);
  });
  return realtime;
}
export function publishUpdate(module: string, recordId?: string) {
  realtime?.to(`module:${module}`).emit("erp:update", { module, recordId, at: new Date().toISOString() });
}

export function disconnectUser(userId: string) {
  for (const socket of realtime?.sockets.sockets.values() ?? [])
    if (socket.data.userId === userId) socket.disconnect(true);
}
