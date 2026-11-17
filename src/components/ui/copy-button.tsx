"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied",
  className,
  variant = "icon",
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  variant?: "icon" | "button";
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const input = document.createElement("textarea");
      input.value = value;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? copiedLabel : label}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-ink-2/70 text-soft transition-colors hover:border-brand/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60",
          variant === "icon" ? "h-9 w-9" : "h-9 px-3 text-[0.76rem] font-semibold",
          className,
        )}
      >
        <Icon name={copied ? "Check" : "Copy"} size={15} className={copied ? "text-teal" : undefined} />
        {variant === "button" && <span>{copied ? copiedLabel : label}</span>}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? `${copiedLabel} to clipboard` : ""}
      </span>
    </>
  );
}
