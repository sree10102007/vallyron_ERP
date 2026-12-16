import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import nodemailer from "nodemailer";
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
  // Accounts are created by the API invitation workflow; the public auth route must not register users.
  emailAndPassword: { enabled: true, disableSignUp: true, requireEmailVerification: false },
  sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
    const host = process.env.SMTP_HOST;
    if (!host) {
      if (process.env.NODE_ENV === "development") {
        console.info(`Password reset requested for ${user.email}; configure SMTP_HOST to deliver the link.`);
        return;
      }
      throw new Error("Password reset email delivery is not configured");
    }
    const transport = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM ?? "Vallyron ERP <no-reply@localhost>",
      to: user.email,
      subject: "Reset your Vallyron ERP password",
      text: `Reset your password using this link: ${url}`,
      html: `<p>Reset your Vallyron ERP password:</p><p><a href="${url}">Reset password</a></p>`,
    });
  },
  user: {
    additionalFields: {
      status: { type: "string", required: false, defaultValue: "active", input: false },
      themePreference: { type: "string", required: false, defaultValue: "system" },
    },
  },
  trustedOrigins: [process.env.WEB_URL ?? "http://localhost:3000"],
});
