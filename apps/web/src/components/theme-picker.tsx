"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { Check, Monitor, Moon, Sun } from "lucide-react";

type ThemePreference = "system" | "light" | "dark";
const options: { value: ThemePreference; label: string; icon: typeof Monitor }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const isThemePreference = (value: string | undefined): value is ThemePreference =>
  value === "system" || value === "light" || value === "dark";

export function ThemePicker({ userTheme }: { userTheme: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const appliedInitialTheme = useRef(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (mounted && !appliedInitialTheme.current) {
      appliedInitialTheme.current = true;
      setTheme(isThemePreference(userTheme) ? userTheme : "system");
    }
  }, [mounted, setTheme, userTheme]);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const currentTheme = isThemePreference(theme)
    ? theme
    : isThemePreference(userTheme)
      ? userTheme
      : "system";

  const chooseTheme = async (nextTheme: ThemePreference) => {
    if (!mounted || saving) return;
    if (nextTheme === currentTheme) {
      setOpen(false);
      return;
    }
    setTheme(nextTheme);
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`${api}/profile/theme`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: nextTheme }),
      });
      if (!response.ok) throw new Error("Theme preference save failed");
      setOpen(false);
    } catch {
      setTheme(currentTheme);
      setError("Could not save this preference. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const ActiveIcon = resolvedTheme === "dark" ? Moon : Sun;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setError("");
          setOpen((value) => !value);
        }}
        disabled={!mounted || saving}
        className="rounded-lg p-2 transition-colors hover:bg-black/5 disabled:cursor-wait disabled:opacity-60 dark:hover:bg-white/5"
        title={`Color theme: ${currentTheme}`}
        aria-label={`Choose color theme. Current setting: ${currentTheme}`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <ActiveIcon size={17} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label="Color theme" className="surface absolute right-0 top-11 z-40 w-44 p-1.5">
          <p className="px-2 py-1.5 text-[11px] font-medium" style={{ color: "var(--muted)" }}>
            Appearance
          </p>
          {options.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={currentTheme === value}
              disabled={saving}
              onClick={() => void chooseTheme(value)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-xs hover:bg-black/5 disabled:opacity-60 dark:hover:bg-white/5"
            >
              <Icon size={15} aria-hidden="true" />
              <span className="flex-1">{label}</span>
              {currentTheme === value && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
          {error && <p role="alert" className="px-2 py-2 text-[11px] text-red-600 dark:text-red-300">{error}</p>}
        </div>
      )}
    </div>
  );
}
