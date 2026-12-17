"use client";

import { useEffect, useId, useState } from "react";
import { MoreHorizontal } from "lucide-react";

type RowAction = { label: string; run: () => void; destructive?: boolean };

export function RowActions({ actions, label = "Record actions" }: { actions: RowAction[]; label?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  useEffect(() => {
    if (!open) return;
    const close = () => {
      const menu = document.getElementById(id);
      if (menu?.matches(":popover-open")) menu.hidePopover();
    };
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [id, open]);
  if (!actions.length) return null;
  return <>
    <button type="button" aria-label={label} popoverTarget={id}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-[var(--bg)]"
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const height = actions.length * 34 + 8;
        setPosition({
          left: Math.max(8, rect.right - 160),
          top: rect.bottom + height + 8 < window.innerHeight ? rect.bottom + 4 : Math.max(8, rect.top - height - 4),
        });
      }}>
      <MoreHorizontal size={18} aria-hidden="true" />
    </button>
    <div id={id} popover="auto" style={position}
      onToggle={(event) => setOpen(event.currentTarget.matches(":popover-open"))}
      className="surface fixed right-auto bottom-auto m-0 w-40 p-1 text-left text-[var(--text)]">
      {actions.map((action) => <button type="button" key={action.label}
        className={`block w-full rounded px-2 py-2 text-left text-xs hover:bg-[var(--bg)] ${action.destructive ? "text-red-600 dark:text-red-400" : ""}`}
        onClick={() => {
          document.getElementById(id)?.hidePopover();
          action.run();
        }}>{action.label}</button>)}
    </div>
  </>;
}
