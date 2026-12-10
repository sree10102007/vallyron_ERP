"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function ResetPasswordPage() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords don’t match.");
      return;
    }
    setBusy(true);
    const result = await authClient.resetPassword({ newPassword: password, token });
    if (result.error) setError(result.error.message ?? "This reset link may have expired.");
    else router.replace("/login");
    setBusy(false);
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={submit} className="surface w-full max-w-md p-8">
        <p className="text-sm font-medium text-violet-600">Account recovery</p>
        <h1 className="mt-2 text-2xl font-semibold">Choose a new password</h1>
        <p className="mt-2 text-sm text-slate-500">Use at least 12 characters and keep it private.</p>
        <label className="mt-6 block text-xs font-medium">
          New password
          <input
            required
            minLength={12}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-2 h-11 w-full rounded-lg border px-3 text-sm"
          />
        </label>
        <label className="mt-4 block text-xs font-medium">
          Confirm password
          <input
            required
            minLength={12}
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="mt-2 h-11 w-full rounded-lg border px-3 text-sm"
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 text-xs text-rose-600">
            {error}
          </p>
        )}
        <button
          disabled={busy || !token}
          className="mt-6 h-11 w-full rounded-lg bg-violet-600 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? "Updating…" : "Update password"}
        </button>
      </form>
    </main>
  );
}
