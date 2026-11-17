"use client";

import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

export type AdminNoticeTone = "success" | "error" | "pending" | "info";

export type AdminNoticeData = {
  tone: AdminNoticeTone;
  message: string;
  title?: string;
};

const styles: Record<
  AdminNoticeTone,
  { wrap: string; icon: React.ReactNode; title: string }
> = {
  success: {
    wrap: "border-teal/30 bg-teal/[0.08] text-teal",
    icon: <Icon name="CheckCircle2" size={16} />,
    title: "Saved",
  },
  error: {
    wrap: "border-rose/30 bg-rose/[0.08] text-rose",
    icon: <Icon name="AlertCircle" size={16} />,
    title: "Action failed",
  },
  pending: {
    wrap: "border-gold/30 bg-gold/[0.08] text-gold",
    icon: <Icon name="Clock" size={16} />,
    title: "Pending approval",
  },
  info: {
    wrap: "border-brand/30 bg-brand/[0.08] text-brand-soft",
    icon: <Icon name="Shield" size={16} />,
    title: "Notice",
  },
};

export function AdminNotice({
  notice,
  onDismiss,
  className,
}: {
  notice: AdminNoticeData | null;
  onDismiss?: () => void;
  className?: string;
}) {
  if (!notice) return null;
  const style = styles[notice.tone];
  const assertive = notice.tone === "error";
  return (
    <div
      role={assertive ? "alert" : "status"}
      aria-live={assertive ? "assertive" : "polite"}
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[0.78rem] leading-relaxed",
        style.wrap,
        className,
      )}
    >
      <span className="mt-0.5 shrink-0">{style.icon}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{notice.title ?? style.title}</p>
        <p className="mt-0.5 opacity-90">{notice.message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="-mr-1 -mt-0.5 shrink-0 rounded-md p-1 opacity-70 transition hover:bg-white/10 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          <Icon name="X" size={13} />
        </button>
      )}
    </div>
  );
}

export function PendingApprovalNotice({
  message = "This request was submitted for a second staff member's approval. No change has been applied yet.",
  onDismiss,
}: {
  message?: string;
  onDismiss?: () => void;
}) {
  return (
    <AdminNotice
      notice={{ tone: "pending", title: "Pending approval", message }}
      onDismiss={onDismiss}
    />
  );
}
