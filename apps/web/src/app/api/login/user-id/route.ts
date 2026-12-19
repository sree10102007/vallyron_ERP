import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@vallyron/db";
import { auth } from "@/lib/auth";

const loginSchema = z.object({
  userId: z.string().uuid(),
  password: z.string().min(1).max(200),
});

const noStore = { "Cache-Control": "no-store" };
function invalidCredentials() {
  return Response.json({ message: "User ID or password is incorrect." }, { status: 401, headers: noStore });
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidCredentials();
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return invalidCredentials();

  let user: { email: string } | undefined;
  try {
    [user] = await db.select({ email: schema.users.email })
      .from(schema.users)
      .where(and(
        eq(schema.users.id, parsed.data.userId),
        eq(schema.users.status, "active"),
        isNull(schema.users.deletedAt),
      ))
      .limit(1);
  } catch {
    return Response.json({ message: "Sign-in is temporarily unavailable. Please try again." }, { status: 503, headers: noStore });
  }

  if (!user) return invalidCredentials();

  const headers = new Headers(request.headers);
  headers.set("content-type", "application/json");
  const signIn = new Request(new URL("/api/auth/sign-in/email", request.url), {
    method: "POST",
    headers,
    body: JSON.stringify({ email: user.email, password: parsed.data.password }),
  });

  let response: Response;
  try {
    response = await auth.handler(signIn);
  } catch {
    return Response.json({ message: "Sign-in is temporarily unavailable. Please try again." }, { status: 503, headers: noStore });
  }

  if (response.status === 400 || response.status === 401) return invalidCredentials();

  const responseHeaders = new Headers(response.headers);
  responseHeaders.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
}