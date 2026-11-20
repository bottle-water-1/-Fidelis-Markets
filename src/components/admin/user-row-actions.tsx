"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { UserActions } from "@/components/admin/user-actions";
import { Icon } from "@/components/ui/icon";

export function UserRowActions({
  userId,
  userEmail,
  status,
  canWrite,
  profile,
}: {
  userId: string;
  userEmail: string;
  status: string;
  canWrite: boolean;
  profile?: {
    firstName: string;
    lastName: string;
    displayName: string;
    phone: string | null;
    country: string | null;
  };
}) {
  const pathname = usePathname();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }

    const updatePosition = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const maxHeight = Math.min(640, window.innerHeight - 24);
      const top = Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - maxHeight - 12));
      const left = Math.max(12, Math.min(rect.right - 380, window.innerWidth - 392));
      setPosition({ top, left, maxHeight });
    };

    updatePosition();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && buttonRef.current?.contains(target)) return;
      if (target && panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative flex justify-end">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={`Actions for ${userEmail}`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[0.7rem] font-medium text-soft hover:border-brand/40 hover:text-white"
      >
        <Icon name="Settings" size={13} /> Actions
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={`Actions for ${userEmail}`}
            style={{ top: position.top, left: position.left, maxHeight: position.maxHeight }}
            className="fixed z-[80] w-[380px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl border border-line-2 bg-panel p-3 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="truncate text-[0.8rem] font-semibold text-white">{userEmail}</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close actions"
                className="rounded-md p-1 text-muted hover:text-white"
              >
                <Icon name="X" size={13} />
              </button>
            </div>
            <UserActions
              userId={userId}
              userEmail={userEmail}
              status={status}
              notes=""
              canWrite={canWrite}
              compact
              profile={profile}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
