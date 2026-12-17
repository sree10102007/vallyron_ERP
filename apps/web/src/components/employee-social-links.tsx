import { Github, Linkedin } from "lucide-react";

export function EmployeeSocialLinks({ githubUsername, linkedinUrl }: {
  githubUsername?: string | null; linkedinUrl?: string | null;
}) {
  if (!githubUsername && !linkedinUrl) return <span className="text-xs text-[var(--muted)]">—</span>;
  return <span className="flex flex-wrap items-center gap-3 text-xs">
    {githubUsername && <a href={`https://github.com/${encodeURIComponent(githubUsername)}`} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-1 underline"><Github size={14} aria-hidden="true" />{githubUsername}</a>}
    {linkedinUrl && <a href={linkedinUrl} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-1 underline"><Linkedin size={14} aria-hidden="true" />LinkedIn</a>}
  </span>;
}

export function EmployeePresence({ online }: { online: boolean }) {
  return <span className="inline-flex items-center gap-1.5 text-xs">
    <span className={`h-2 w-2 rounded-full ${online ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden="true" />
    {online ? "Online" : "Offline"}
  </span>;
}
