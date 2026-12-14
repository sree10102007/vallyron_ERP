import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db, schema } from "@vallyron/db";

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
  emailAndPassword: { enabled: true, requireEmailVerification: false, minPasswordLength: 8 },
  user: {
    additionalFields: {
      status: { type: "string", required: false, defaultValue: "active", input: false },
      themePreference: { type: "string", required: false, defaultValue: "dark" },
    },
  },
});
