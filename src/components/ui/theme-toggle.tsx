"use client";

import { Icon } from "@/components/ui/icon";
import { useTheme } from "@/components/ui/theme-provider";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const next = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className={cn(
        "grid h-9 w-9 place-items-center rounded-lg border border-line text-soft transition-colors",
        "hover:border-line-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60",
        className,
      )}
    >
      <Icon name={theme === "dark" ? "Sun" : "Moon"} size={17} />
    </button>
  );
}
