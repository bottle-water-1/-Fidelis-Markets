"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

type ToastTone = "success" | "error" | "info";
type Toast = { id: string; message: string; tone: ToastTone };

type ToastContextValue = {
  toast: (message: string, tone?: ToastTone) => void;
  success: (message: string) => void;
  error: (message: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const toneStyles: Record<ToastTone, { wrap: string; icon: IconName }> = {
  success: { wrap: "border-teal/30 bg-teal/10 text-teal", icon: "CheckCircle2" },
  error: { wrap: "border-rose/30 bg-rose/10 text-rose", icon: "AlertCircle" },
  info: { wrap: "border-brand/30 bg-brand/10 text-brand-soft", icon: "Info" },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setToasts((current) => [...current, { id, message, tone }]);
      if (typeof window !== "undefined") {
        window.setTimeout(() => dismiss(id), 5200);
      }
    },
    [dismiss],
  );

  const value: ToastContextValue = {
    toast,
    success: useCallback((message: string) => toast(message, "success"), [toast]),
    error: useCallback((message: string) => toast(message, "error"), [toast]),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[120] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role={item.tone === "error" ? "alert" : "status"}
            className={cn(
              "pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-[0.8rem] font-medium shadow-2xl backdrop-blur",
              toneStyles[item.tone].wrap,
            )}
          >
            <Icon name={toneStyles[item.tone].icon} size={16} className="mt-0.5 shrink-0" />
            <span className="flex-1 text-white">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="text-current opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
            >
              <Icon name="X" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
