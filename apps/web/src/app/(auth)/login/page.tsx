"use client";
import { useState } from "react";
import Image from "next/image";
import { authClient } from "@/lib/auth-client";
import { ArrowRight, Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const isUserId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(identifier.trim());
      if (isUserId) {
        const response = await fetch("/api/login/user-id", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: identifier.trim(), password }),
        });
        if (!response.ok) {
          const result = (await response.json().catch(() => null)) as { message?: string; error?: { message?: string } } | null;
          setError(result?.message ?? result?.error?.message ?? "User ID or password is incorrect.");
          return;
        }
      } else {
        const { error } = await authClient.signIn.email({ email: identifier.trim(), password });
        if (error) {
          setError(error.message ?? "Sign in failed");
          return;
        }
      }
      await fetch("/backend-api/attendance/check-in", { method: "POST", signal: AbortSignal.timeout(5000) }).catch(() => undefined);
      window.location.assign("/home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="flex min-h-screen">
      <section className="relative hidden w-[52%] flex-col justify-between overflow-hidden bg-[#17142f] p-12 text-white lg:flex">
        <div className="absolute -right-28 -top-28 h-[500px] w-[500px] rounded-full border border-white/10" />
        <div className="absolute -right-12 -top-12 h-[360px] w-[360px] rounded-full border border-white/10" />
        <div className="flex w-fit items-center justify-center rounded-2xl bg-black/80 p-2">
          <Image
            src="/vallyron-logo.png"
            alt="Vallyron Technologies"
            width={150}
            height={148}
            priority
            className="h-[112px] w-[114px] object-contain"
          />
        </div>
        <div className="relative max-w-xl">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[.2em] text-violet-300">
            Business, in good order
          </p>
          <h1 className="text-5xl font-semibold leading-[1.12] tracking-[-.04em]">
            A clearer view of everything you build.
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-white/60">
            Your clients, people and finances together — with room to focus on the work ahead.
          </p>
        </div>
        <p className="text-xs text-white/40">© 2026 Vallyron Technologies</p>
      </section>
      <section className="flex flex-1 items-center justify-center px-6 py-12">
        <form onSubmit={submit} className="w-full max-w-[380px]">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <div className="flex h-9 w-11 items-center justify-center rounded-lg bg-[#090909] px-1.5">
              <Image src="/vallyron-symbol.png" alt="" width={48} height={30} className="h-auto w-full" />
            </div>
            <span className="font-semibold">Vallyron</span>
          </div>
          <p className="text-sm font-medium text-[#675cf5]">Welcome back</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">Sign in to your workspace</h2>
          <p className="mt-2 text-sm text-slate-500">Use your user ID or work email.</p>
          <label className="mt-8 block text-xs font-medium">User ID or work email</label>
          <input
            required
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="User ID or you@company.in"
            className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-transparent px-3 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
          />
          <div className="mt-5 flex items-center justify-between">
            <label className="text-xs font-medium">Password</label>
            <a href="/forgot-password" className="text-xs font-medium text-[#675cf5]">
              Forgot password?
            </a>
          </div>
          <div className="relative mt-2">
            <input
              required
              type={show ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="h-11 w-full rounded-lg border border-slate-200 bg-transparent px-3 pr-10 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute right-3 top-3 text-slate-400"
            >
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-xs text-red-600">
              {error}
            </p>
          )}
          <button
            disabled={busy}
            className="mt-7 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#675cf5] text-sm font-medium text-white transition hover:bg-[#574be2] disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={16} />
          </button>
          <p className="mt-8 text-center text-xs text-slate-400">Protected access for your organization</p>
        </form>
      </section>
    </main>
  );
}
