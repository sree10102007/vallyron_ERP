"use client";

import { Command } from "cmdk";
import { Command as CommandIcon, X } from "lucide-react";
import type { ComponentType, CSSProperties } from "react";

export type CommandPage = {
  label: string;
  href: string;
  icon: ComponentType<{ size?: number; style?: CSSProperties }>;
};

export function CommandPalette({
  items,
  search,
  onSearchChange,
  onClose,
  onSelect,
}: {
  items: CommandPage[];
  search: string;
  onSearchChange: (value: string) => void;
  onClose: () => void;
  onSelect: (href: string) => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 p-4 pt-[15vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="surface w-full max-w-lg overflow-hidden">
        <Command shouldFilter={false} value={search} onValueChange={onSearchChange} className="w-full">
          <div className="flex items-center gap-3 border-b px-4" style={{ borderColor: "var(--line)" }}>
            <CommandIcon size={17} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <Command.Input
              autoFocus
              placeholder="Jump to a page..."
              className="h-14 flex-1 bg-transparent outline-none"
              aria-label="Find a page"
            />
            <button type="button" onClick={onClose} aria-label="Close quick search">
              <X size={16} />
            </button>
          </div>
          <Command.List className="max-h-[55vh] overflow-auto p-2">
            {items.map(({ label, href, icon: Icon }) => (
              <Command.Item
                key={href}
                value={label}
                onSelect={() => onSelect(href)}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 aria-selected:bg-black/5 dark:aria-selected:bg-white/5"
              >
                <Icon size={16} style={{ color: "var(--muted)" }} aria-hidden="true" />
                <span className="flex-1">{label}</span>
                <span className="text-[10px]" style={{ color: "var(--muted)" }}>
                  Open
                </span>
              </Command.Item>
            ))}
            <Command.Empty className="p-6 text-center text-sm" style={{ color: "var(--muted)" }}>
              No matching pages
            </Command.Empty>
          </Command.List>
          <div
            className="flex justify-between border-t px-4 py-2 text-[10px]"
            style={{ borderColor: "var(--line)", color: "var(--muted)" }}
          >
            <span>Navigate to any page</span>
            <span>ESC to close</span>
          </div>
        </Command>
      </div>
    </div>
  );
}
