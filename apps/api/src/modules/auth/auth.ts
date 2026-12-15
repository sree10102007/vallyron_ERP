import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@vallyron/db";

async function requireActiveUser(userId: string) {
  const [user] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.id, userId),
        eq(schema.users.status, "active"),
        isNull(schema.users.deletedAt),
      ),
    )
    .limit(1);
  if (!user)
    throw new APIError("FORBIDDEN", {
      message: "This account is not active",
    });
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.authSessions,
      account: schema.authAccounts,
      verification: schema.authVerifications,
    },
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  advanced: { database: { generateId: "uuid" } },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          await requireActiveUser(session.userId);
          return { data: session };
        },
      },
    },
  },
  emailAndPassword: { enabled: true, requireEmailVerification: false },
  user: {
    additionalFields: {
      status: { type: "string", required: false, defaultValue: "active", input: false },
      themePreference: { type: "string", required: false, defaultValue: "system" },
    },
  },
});
