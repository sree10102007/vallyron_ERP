"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
type Invite = { name: string; email: string; expiresAt: string };

export default function JoinWorkspacePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetch(`${api}/invitations/${token}`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message ?? "This invite link is no longer valid.");
        setInvite(result.data);
      })
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false));
  }, [token]);

  async function join(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!invite) return;
    setSaving(true);
    setError("");
    const signup = await authClient.signUp.email({ name: invite.name, email: invite.email, password });
    if (signup.error) { setError(signup.error.message ?? "Could not create your account."); setSaving(false); return; }
    const accepted = await fetch(`${api}/invitations/${token}/accept`, { method: "POST", credentials: "include" });
    if (!accepted.ok) {
      const result = await accepted.json().catch(() => ({}));
      setError(result.message ?? "Your account was created, but the invite could not be completed. Sign in and try the link again.");
      setSaving(false);
      return;
    }
    router.push("/home");
  }

  return <main className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4 text-[var(--text)]"><section className="surface w-full max-w-md p-7"><p className="text-xs font-semibold" style={{ color: "var(--accent)" }}>VALLYRON WORKSPACE</p><h1 className="mt-3 text-2xl font-semibold">Join your team</h1><p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>One shared workspace for projects, clients and team progress.</p>{loading ? <p className="mt-8 text-sm" style={{ color: "var(--muted)" }}>Checking invite link…</p> : invite ? <form onSubmit={join} className="mt-7 space-y-4"><div className="rounded-lg bg-[var(--bg)] p-3 text-sm"><p className="font-medium">{invite.name}</p><p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>{invite.email}</p></div><label className="block text-xs font-medium">Create a password<input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-10 w-full rounded-lg bg-[var(--bg)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]"/></label>{error && <p role="alert" className="text-xs text-rose-400">{error}</p>}<button disabled={saving} className="h-10 w-full rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-white disabled:opacity-50">{saving ? "Joining…" : "Join workspace"}</button></form> : <p role="alert" className="mt-7 rounded-lg bg-[var(--bg)] p-3 text-sm">{error}</p>}</section></main>;
}
