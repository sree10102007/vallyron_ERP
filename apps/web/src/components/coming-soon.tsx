import { ArrowLeft, BellRing, Clock3, Sparkles } from "lucide-react";
import Link from "next/link";
export function ComingSoonPage({ title }: { title: string }) {
  return (
    <div className="mx-auto flex min-h-[68vh] max-w-xl flex-col items-center justify-center text-center">
      <div
        className="relative mb-6 flex h-20 w-20 items-center justify-center rounded-[26px]"
        style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
      >
        <Clock3 size={32} />
        <span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--panel)] shadow">
          <Sparkles size={14} />
        </span>
      </div>
      <span
        className="rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[.16em]"
        style={{ borderColor: "var(--line)", color: "var(--accent)" }}
      >
        Coming soon
      </span>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 max-w-md text-sm leading-6" style={{ color: "var(--muted)" }}>
        We’re shaping this part of Vallyron to fit the way your team works. This workspace will be ready in a
        future release.
      </p>
      <div className="mt-7 flex gap-3">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium"
          style={{ borderColor: "var(--line)" }}
        >
          <ArrowLeft size={14} />
          Back to overview
        </Link>
        <button
          className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium text-white"
          style={{ background: "var(--accent)" }}
        >
          <BellRing size={14} />
          Notify me
        </button>
      </div>
    </div>
  );
}
