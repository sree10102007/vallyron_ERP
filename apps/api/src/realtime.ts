import { Server } from "socket.io";
import { fromNodeHeaders } from "better-auth/node";
import { modules } from "@vallyron/shared";
import { getUserAccess } from "@vallyron/db";
import { auth } from "./modules/auth/auth.js";

let realtime: Server | undefined;
export function initializeRealtime(httpServer: unknown, origin: string) {
  realtime = new Server(httpServer as never, { cors: { origin, credentials: true } });
  realtime.use(async (socket, next) => {
    try {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(socket.request.headers) });
      if (!session) return next(new Error("Unauthorized"));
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
