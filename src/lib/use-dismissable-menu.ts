"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Shared header-menu state. Only one registered menu can be open at a time,
 * and every menu closes on outside pointer-down, Escape, or navigation.
 */
type Listener = (active: string | null) => void;

const listeners = new Set<Listener>();
let activeMenu: string | null = null;

function publish(next: string | null) {
  if (activeMenu === next) return;
  activeMenu = next;
  listeners.forEach((listener) => listener(activeMenu));
}

export function useDismissableMenu(id: string) {
  const [open, setOpenState] = useState(false);
  const openRef = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const setOpen = useCallback(
    (next: boolean | ((current: boolean) => boolean)) => {
      const value = typeof next === "function" ? next(openRef.current) : next;
      openRef.current = value;
      setOpenState(value);
      publish(value ? id : null);
    },
    [id],
  );

  useEffect(() => {
    const listener = (active: string | null) => {
      if (active === id) return;
      openRef.current = false;
      setOpenState(false);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (activeMenu === id) publish(null);
    };
  }, [id]);

  useEffect(() => {
    setOpen(false);
  }, [pathname, setOpen]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen]);

  return { open, setOpen, menuRef };
}
