"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3 } from "lucide-react";
import { API_BASE_URL } from "@/lib/api-url";
import { usePermission } from "@/lib/permissions";

type Session = { startedAt: string; endedAt: string; summary: string | null };
type Attendance = { record: { sessions: Session[]; checkOut: string | null } | null; activeSince: string | null };
const key = ["attendance-today"];
export async function attendanceRequest(path: string, options?: RequestInit): Promise<Attendance> {
  const response = await fetch(`${API_BASE_URL}/attendance/${path}`, { credentials: "include", ...options });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error?.message ?? result?.message ?? "Could not update attendance. Try again.");
  return result.data;
}
export function saveCheckout(startedAt: string, summary: string) {
  return attendanceRequest("check-out", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ startedAt, summary }) });
}

export function CheckoutSummary({ signOut, onCancel, onSave }: {
  signOut?: boolean; onCancel: () => void; onSave: (summary: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [summary, setSummary] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="surface m-auto w-[min(28rem,calc(100vw-2rem))] p-5 text-[var(--text)] backdrop:bg-black/40"
    aria-labelledby="checkout-heading" onCancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }}>
    <form className="space-y-3" onSubmit={async (event) => {
      event.preventDefault();
      if (!summary.trim() || busy) return;
      setBusy(true);
      setError("");
      try { await onSave(summary.trim()); }
      catch (cause) { setError((cause as Error).message); }
      finally { setBusy(false); }
    }}>
      <h2 id="checkout-heading" className="text-base font-semibold">{signOut ? "Check out and sign out" : "Check out"}</h2>
      <label className="block text-sm font-medium">What did you complete?
        <textarea autoFocus required rows={3} maxLength={500} value={summary} onChange={(event) => setSummary(event.target.value)}
          placeholder="Briefly describe the work you completed." className="mt-1 block w-full rounded-lg border p-2 text-sm" />
      </label>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={onCancel} className="rounded-lg border px-3 py-2 text-sm">Cancel</button>
        <button disabled={busy || !summary.trim()} className="rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : signOut ? "Check out and sign out" : "Save and check out"}
        </button>
      </div>
    </form>
  </dialog>;
}

function time(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function HomeAttendance() {
  const canView = usePermission("attendance", "view");
  const canCheckIn = usePermission("attendance", "create");
  const client = useQueryClient();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const today = useQuery({ queryKey: key, enabled: canView, retry: false, staleTime: 0,
    queryFn: ({ signal }) => attendanceRequest("today", { signal }) });
  const active = today.data?.activeSince;
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [active]);
  const start = useMutation({
    mutationFn: () => attendanceRequest("check-in", { method: "POST" }),
    onMutate: () => client.cancelQueries({ queryKey: key }),
    onSuccess: (record) => client.setQueryData(key, record),
  });

  if (!canView) return null;
  const record = today.data?.record;
  const elapsed = (from: string, to: number) => Math.max(0, to - Date.parse(from));
  const total = (record?.sessions ?? []).reduce((sum, entry) => sum + elapsed(entry.startedAt, Date.parse(entry.endedAt)), 0)
    + (active && record && !record.checkOut ? elapsed(active, now) : 0);
  const minutes = Math.floor(total / 60_000);
  return <section aria-labelledby="home-attendance" className="surface mb-4 flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
    <div className="flex items-start gap-3">
      <Clock3 size={19} className="mt-0.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
      <div>
        <h2 id="home-attendance" className="text-sm font-semibold">Today’s attendance</h2>
        <p role="status" className="mt-1 text-xs text-[var(--muted)]">
          {start.isPending ? "Recording check-in…" : active ? `Checked in at ${time(active)}`
            : record?.checkOut ? `Checked out at ${time(record.checkOut)}`
            : today.isSuccess ? "You haven’t checked in today." : today.isPending ? "Loading attendance…" : ""}
        </p>
        {today.isSuccess && <p className="mt-1 text-sm font-medium">Total today: {Math.floor(minutes / 60)}h {minutes % 60}m</p>}
        {(start.error || today.error) && <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{(start.error ?? today.error)?.message}</p>}
      </div>
    </div>
    {today.isError ? <button type="button" disabled={today.isFetching} onClick={() => void today.refetch()} className="rounded-lg border px-3 py-2 text-sm">Retry</button>
      : today.isSuccess && (active || canCheckIn) && <button type="button" disabled={start.isPending} onClick={() => active ? setConfirm(active) : start.mutate()}
        className="min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white transition active:scale-95 disabled:opacity-70">
        {start.isPending ? "Checking in…" : active ? "Check out" : "Check in"}
      </button>}
    {confirm && <CheckoutSummary onCancel={() => setConfirm(null)} onSave={async (summary) => {
      await client.cancelQueries({ queryKey: key });
      const next = await saveCheckout(confirm, summary);
      client.setQueryData(key, next);
      setConfirm(null);
    }} />}
  </section>;
}
