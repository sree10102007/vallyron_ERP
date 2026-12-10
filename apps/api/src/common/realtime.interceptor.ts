import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import type { Request } from "express";
import { Observable, tap } from "rxjs";
import { publishUpdate } from "../realtime.js";

@Injectable()
export class RealtimeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next.handle();
    const parts = request.path.split("/").filter(Boolean);
    const route = parts[parts.indexOf("api") + 1] ?? parts[0];
    const module = route === "profile" ? "users" : route === "profit-loss" ? "dashboard" : (route ?? "erp");
    const recordId = typeof request.params.id === "string" ? request.params.id : undefined;
    return next.handle().pipe(
      tap(() => {
        publishUpdate(module, recordId);
        publishUpdate("dashboard");
      }),
    );
  }
}
