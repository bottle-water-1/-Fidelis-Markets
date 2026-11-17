"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminNoticeData } from "@/components/admin/admin-notice";

export type AdminActionOptions = {
  /** Shown when the mutation completes without dual control. */
  success?: string;
  errorFallback?: string;
  pendingMessage?: string;
  reason?: string;
  refresh?: boolean;
  onSuccess?: (data: Record<string, unknown>) => void;
};

export type AdminActionResult<T = Record<string, unknown>> = {
  ok: boolean;
  data?: T;
  pending?: boolean;
  stepUp?: boolean;
  error?: string;
};

export type StepUpRequest = { reason?: string; retry: () => void };

/**
 * Shared mutation pipeline for the back office: response.ok check, JSON parse,
 * 428 step-up handling, dual-control `pending` responses and accessible notices.
 */
export function useAdminAction() {
  const router = useRouter();
  const [notice, setNotice] = useState<AdminNoticeData | null>(null);
  const [busy, setBusy] = useState(false);
  const [stepUp, setStepUp] = useState<StepUpRequest | null>(null);

  const run = useCallback(function invoke<T = Record<string, unknown>>(
    url: string,
    init: RequestInit,
    options: AdminActionOptions = {},
  ): Promise<AdminActionResult<T>> {
    setNotice(null);
    setBusy(true);
    return (async () => {
      try {
        const response = await fetch(url, {
          ...init,
          headers: {
            "Content-Type": "application/json",
            ...(init.headers ?? {}),
          },
        });
        const data = (await response.json().catch(() => ({}))) as Record<string, unknown> & {
          error?: string;
          code?: string;
        };

        if (response.status === 428 || data.code === "step_up_required") {
          setStepUp({
            reason: options.reason,
            retry: () => {
              void invoke<T>(url, init, options);
            },
          });
          return { ok: false, stepUp: true, data: data as T };
        }

        if (!response.ok || data.ok === false) {
          const message = data.error ?? options.errorFallback ?? "The request could not be completed.";
          setNotice({ tone: "error", title: "Action failed", message });
          return { ok: false, error: message, data: data as T };
        }

        const pending = Boolean(data.pending || data.approvalId);
        if (pending) {
          setNotice({
            tone: "pending",
            title: "Pending approval",
            message:
              options.pendingMessage ??
              "Submitted for a second staff member's approval. No change has been applied yet.",
          });
        } else if (options.success) {
          setNotice({ tone: "success", title: "Done", message: options.success });
        }

        if (options.refresh !== false) router.refresh();
        options.onSuccess?.(data);
        return { ok: true, pending, data: data as T };
      } catch {
        setNotice({
          tone: "error",
          title: "Network error",
          message: "Could not reach the server. Check your connection and try again.",
        });
        return { ok: false, error: "Network error" };
      } finally {
        setBusy(false);
      }
    })();
  }, [router]);

  return {
    run,
    busy,
    notice,
    setNotice,
    dismissNotice: () => setNotice(null),
    stepUp,
    closeStepUp: () => setStepUp(null),
  };
}

export type AdminAction = ReturnType<typeof useAdminAction>;
