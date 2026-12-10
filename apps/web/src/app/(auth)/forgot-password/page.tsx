"use client";
import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await authClient.requestPasswordReset({
            email,
            redirectTo: `${window.location.origin}/reset-password`,
          });
          setSent(true);
        }}
        className="surface w-full max-w-md p-8"
      >
        <p className="text-sm font-medium text-violet-600">Account recovery</p>
        <h1 className="mt-2 text-2xl font-semibold">Reset your password</h1>
        <p className="mt-2 text-sm text-slate-500">We’ll send a reset link to your work email.</p>
        {sent ? (
          <p className="mt-6 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
            If that address is registered, a reset link is on its way.
          </p>
        ) : (
          <>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.in"
              className="mt-6 h-11 w-full rounded-lg border px-3 text-sm"
            />
            <button className="mt-4 h-11 w-full rounded-lg bg-violet-600 text-sm font-medium text-white">
              Send reset link
            </button>
          </>
        )}
        <Link href="/login" className="mt-5 block text-center text-sm text-violet-600">
          Back to sign in
        </Link>
      </form>
    </main>
  );
}
