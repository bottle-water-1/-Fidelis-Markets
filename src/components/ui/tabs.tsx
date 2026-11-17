"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type TabItem = {
  id: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
};

export function Tabs({
  items,
  defaultId,
  onChange,
  className,
  ariaLabel = "Sections",
}: {
  items: TabItem[];
  defaultId?: string;
  onChange?: (id: string) => void;
  className?: string;
  ariaLabel?: string;
}) {
  const baseId = useId();
  const [active, setActive] = useState(defaultId ?? items.find((item) => !item.disabled)?.id ?? "");
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeItem = items.find((item) => item.id === active) ?? items[0];

  const select = (id: string) => {
    setActive(id);
    onChange?.(id);
  };

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const enabled = items.map((item, i) => ({ item, i })).filter(({ item }) => !item.disabled);
    if (enabled.length === 0) return;
    const positions = enabled.map(({ i }) => i);
    const current = positions.indexOf(index);
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % positions.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + positions.length) % positions.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = positions.length - 1;
    else return;
    event.preventDefault();
    const targetIndex = positions[next];
    select(items[targetIndex].id);
    refs.current[targetIndex]?.focus();
  };

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex w-full gap-1 overflow-x-auto rounded-xl border border-line bg-ink-2/60 p-1"
      >
        {items.map((item, index) => (
          <button
            key={item.id}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${item.id}`}
            aria-selected={item.id === activeItem?.id}
            aria-controls={`${baseId}-panel-${item.id}`}
            tabIndex={item.id === activeItem?.id ? 0 : -1}
            disabled={item.disabled}
            onKeyDown={(event) => onKeyDown(event, index)}
            onClick={() => select(item.id)}
            className={cn(
              "shrink-0 rounded-lg px-3.5 py-2 text-[0.78rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60",
              item.id === activeItem?.id
                ? "bg-panel-3 text-white shadow-sm"
                : "text-muted hover:bg-white/[0.04] hover:text-soft",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      {activeItem && (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${activeItem.id}`}
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          tabIndex={0}
          className="mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}
