import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from "@nestjs/common";
import type { Response } from "express";
import { ZodError } from "zod";

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    if (process.env.NODE_ENV === "development") console.error(exception);
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<{ url?: string }>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let error: { code: string; message: string; details?: unknown } = {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred",
    };
    if (exception instanceof ZodError) {
      status = HttpStatus.BAD_REQUEST;
      error = {
        code: "VALIDATION_FAILED",
        message: "Request validation failed",
        details: exception.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (
        body &&
        typeof body === "object" &&
        "error" in body &&
        body.error &&
        typeof body.error === "object"
      ) {
        error = body.error as typeof error;
      } else {
        const message =
          body && typeof body === "object" && "message" in body ? body.message : exception.message;
        error = {
          code: `HTTP_${status}`,
          message: Array.isArray(message) ? message.join("; ") : String(message),
        };
      }
    }
    response.status(status).json({ error, path: request.url, statusCode: status });
  }
}
