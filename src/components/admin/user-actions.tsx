"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { ImpersonateButton } from "@/components/admin/impersonate-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { formatDateTime } from "@/lib/utils";

const STATUSES = ["pending_verification", "active", "restricted", "suspended", "closed"];

type Panel =
  | null
  | "account"
  | "sessions"
  | "ban"
  | "credit"
  | "reset"
  | "notify"
  | "email";

type UserSession = {
  id: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  active: boolean;
};

export function UserActions({
  userId,
  userEmail,
  status,
  notes,
  canWrite,
  compact = false,
}: {
  userId: string;
  userEmail: string;
  status: string;
  notes: string;
  canWrite: boolean;
  compact?: boolean;
}) {
  const action = useAdminAction();
  const [panel, setPanel] = useState<Panel>(null);
  const [nextStatus, setNextStatus] = useState(status);
  const [adminNotes, setAdminNotes] = useState(notes);
  const [sessions, setSessions] = useState<UserSession[] | null>(null);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [direction, setDirection] = useState<"credit" | "debit">("credit");
  const [amount, setAmount] = useState("100");
  const [reason, setReason] = useState("");
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [notifyTitle, setNotifyTitle] = useState("");
  const [notifyBody, setNotifyBody] = useState("");

  useEffect(() => {
    if (panel !== "sessions") return;
    let active = true;
    setSessions(null);
    setSessionsError(null);
    void (async () => {
      try {
        const response = await fetch(`/api/admin/users/${userId}/sessions`, { cache: "no-store" });
        const json = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok || !Array.isArray(json.sessions)) {
          setSessionsError(json.error ?? "Could not load login activity.");
          return;
        }
        setSessions(json.sessions as UserSession[]);
      } catch {
        if (active) setSessionsError("Network error — please try again.");
      }
    })();
    return () => {
      active = false;
    };
  }, [panel, userId]);

  function open(next: Panel) {
    action.setNotice(null);
    setPanel((current) => (current === next ? null : next));
  }

  function note(message: string) {
    return [adminNotes.trim(), message].filter(Boolean).join("\n").slice(0, 5000);
  }

  function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!canWrite) return;
    void action.run(
      `/api/admin/users/${userId}`,
      { method: "PATCH", body: JSON.stringify({ status: nextStatus, adminNotes }) },
      { success: "Account status and notes saved.", reason: `Update account ${userEmail}` },
    );
  }

  function forceLogout() {
    void action.run(
      `/api/admin/users/${userId}/sessions`,
      { method: "DELETE" },
      { success: "All client sessions for this account were revoked.", reason: `Log out ${userEmail}` },
    );
  }

  function banAccount() {
    if (reason.trim().length < 8) return;
    void action.run(
      `/api/admin/users/${userId}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          status: "suspended",
          adminNotes: note(`Suspended by admin: ${reason.trim()}`),
        }),
      },
      {
        success: "Account suspended and all client sessions revoked.",
        reason: `Suspend account ${userEmail}`,
      },
    );
  }

  function adjustBalance(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || reason.trim().length < 8) return;
    void action.run(
      "/api/admin/ledger/adjustments",
      {
        method: "POST",
        body: JSON.stringify({
          userId,
          direction,
          amount: value,
          reason: reason.trim(),
          idempotencyKey: `ui:${userId}:${Date.now()}`,
        }),
      },
      {
        success: `${direction === "credit" ? "Credit" : "Debit"} submitted for ledger processing.`,
        reason: `${direction} $${value.toFixed(2)} for ${userEmail}`,
      },
    );
  }

  function resetPassword() {
    setTempPassword(null);
    void action.run<{ password?: string }>(
      `/api/admin/users/${userId}/reset-password`,
      { method: "POST" },
      {
        success: "Temporary password generated. Copy it now — it will not be shown again.",
        reason: `Reset password for ${userEmail}`,
        onSuccess: (data) => {
          if (typeof data.password === "string") setTempPassword(data.password);
        },
      },
    );
  }

  function sendMessage(channel: "in_app" | "email", event: React.FormEvent) {
    event.preventDefault();
    if (notifyTitle.trim().length < 3 || notifyBody.trim().length < 3) return;
    void action.run(
      `/api/admin/users/${userId}/notify`,
      {
        method: "POST",
        body: JSON.stringify({
          channel,
          title: notifyTitle.trim(),
          body: notifyBody.trim(),
        }),
      },
      {
        reason: `${channel === "email" ? "Send demo email to" : "Notify"} ${userEmail}`,
        onSuccess: (data) => {
          if (typeof data.message === "string") action.setNotice({ tone: "success", title: "Done", message: data.message });
          setNotifyTitle("");
          setNotifyBody("");
        },
      },
    );
  }

  async function copyPassword() {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      setCopied(false);
    }
  }

  if (!canWrite) {
    return (
      <p className="rounded-xl border border-line/70 bg-ink/40 p-3 text-[0.72rem] text-muted">
        Your role has read-only access to accounts.
      </p>
    );
  }

  const items: Array<{
    id: Exclude<Panel, null>;
    label: string;
    hint: string;
    icon: "UserCog" | "History" | "Shield" | "Coins" | "Lock" | "Bell" | "Mail";
  }> = [
    { id: "account", label: "Account status & notes", hint: "Change status or edit internal notes", icon: "UserCog" },
    { id: "sessions", label: "Login Activity", hint: "Review active and past client sessions", icon: "History" },
    { id: "ban", label: "Ban / Disable Account", hint: "Suspend access and revoke sessions", icon: "Shield" },
    { id: "credit", label: "Credit / Debit", hint: "Apply a ledger adjustment with dual control", icon: "Coins" },
    { id: "reset", label: "Reset Password", hint: "Generate a one-time temporary password", icon: "Lock" },
    { id: "notify", label: "Notify User dashboard", hint: "Create an in-app notification", icon: "Bell" },
    { id: "email", label: "Send Email", hint: "Record a demo email in the dev sink", icon: "Mail" },
  ];

  return (
    <div className="space-y-3">
      <ActionFeedback action={action} />

      {panel ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-line/70 pb-2">
            <button
              type="button"
              onClick={() => setPanel(null)}
              className="inline-flex items-center gap-1.5 text-[0.72rem] font-medium text-muted hover:text-white"
            >
              <Icon name="ArrowLeft" size={13} /> All actions
            </button>
            <Badge tone="neutral">{userEmail}</Badge>
          </div>

          {panel === "account" && (
            <form onSubmit={saveProfile} className="space-y-2">
              <label htmlFor={`status-${userId}`} className="block text-[0.72rem] font-medium text-soft">
                Account status
              </label>
              <Select
                id={`status-${userId}`}
                value={nextStatus}
                onChange={(event) => setNextStatus(event.target.value)}
                className="h-10 w-full text-[0.78rem]"
              >
                {STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {option.replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
              {!compact && (
                <Field
                  id={`notes-${userId}`}
                  label="Internal notes"
                  value={adminNotes}
                  onChange={(event) => setAdminNotes(event.target.value)}
                  maxLength={5000}
                  placeholder="Compliance context, contact history, review outcomes…"
                />
              )}
              <Button type="submit" size="sm" loading={action.busy} className="w-full">
                <Icon name="Check" size={14} /> Save account
              </Button>
            </form>
          )}

          {panel === "sessions" && (
            <div className="space-y-3">
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {sessions === null && <p className="text-[0.74rem] text-muted">Loading login activity…</p>}
                {sessionsError && <p className="text-[0.74rem] text-rose">{sessionsError}</p>}
                {sessions?.length === 0 && <p className="text-[0.74rem] text-muted">No client sessions recorded.</p>}
                {sessions?.map((session) => (
                  <div key={session.id} className="rounded-lg border border-line bg-ink-2/40 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[0.73rem] font-semibold text-white">
                        {session.ip ?? "Unknown IP"}
                      </span>
                      <Badge tone={session.active ? "teal" : "neutral"}>
                        {session.active ? "Active" : "Ended"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[0.66rem] text-muted" title={session.userAgent ?? undefined}>
                      {session.userAgent ?? "Unknown device"}
                    </p>
                    <p className="mt-0.5 text-[0.64rem] text-muted">
                      {formatDateTime(session.createdAt)} · expires {formatDateTime(session.expiresAt)}
                    </p>
                  </div>
                ))}
              </div>
              <Button type="button" size="sm" variant="danger" loading={action.busy} onClick={forceLogout} className="w-full">
                <Icon name="LogOut" size={14} /> Force logout all sessions
              </Button>
            </div>
          )}

          {panel === "ban" && (
            <div className="space-y-2">
              <p className="text-[0.74rem] leading-relaxed text-soft">
                Suspending this account blocks client access and revokes all active sessions.
                This does not delete any records.
              </p>
              <Field
                label="Reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Reason for suspension"
                maxLength={500}
              />
              <Button
                type="button"
                size="sm"
                variant="danger"
                loading={action.busy}
                disabled={reason.trim().length < 8}
                onClick={banAccount}
                className="w-full"
              >
                <Icon name="Shield" size={14} /> Suspend account
              </Button>
            </div>
          )}

          {panel === "credit" && (
            <form onSubmit={adjustBalance} className="space-y-2">
              <Select
                label="Direction"
                value={direction}
                onChange={(event) => setDirection(event.target.value as "credit" | "debit")}
              >
                <option value="credit">Credit — add demo balance</option>
                <option value="debit">Debit — remove demo balance</option>
              </Select>
              <Field
                label="Amount (USD)"
                type="number"
                min="0.01"
                max="1000000"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
              <Field
                label="Reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="At least 8 characters"
                maxLength={500}
              />
              <Button
                type="submit"
                size="sm"
                loading={action.busy}
                disabled={!Number.isFinite(Number(amount)) || Number(amount) <= 0 || reason.trim().length < 8}
                className="w-full"
              >
                <Icon name="Coins" size={14} /> Submit adjustment
              </Button>
              <p className="text-[0.64rem] leading-relaxed text-muted">
                Uses the double-entry ledger. Large adjustments require a second staff approval.
              </p>
            </form>
          )}

          {panel === "reset" && (
            <div className="space-y-2">
              <p className="text-[0.74rem] leading-relaxed text-soft">
                Generates a strong temporary password, signs out every client session and notifies
                the user. The password is shown once.
              </p>
              <Button type="button" size="sm" loading={action.busy} onClick={resetPassword} className="w-full">
                <Icon name="Lock" size={14} /> Generate temporary password
              </Button>
              {tempPassword && (
                <div className="space-y-2 rounded-xl border border-gold/30 bg-gold/[0.06] p-3">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-gold">
                    Temporary password — copy now
                  </p>
                  <code className="block break-all text-[0.8rem] font-semibold text-white">{tempPassword}</code>
                  <Button type="button" size="sm" variant="secondary" onClick={() => void copyPassword()} className="w-full">
                    <Icon name={copied ? "Check" : "Copy"} size={13} /> {copied ? "Copied" : "Copy password"}
                  </Button>
                </div>
              )}
            </div>
          )}

          {panel === "notify" && (
            <form onSubmit={(event) => sendMessage("in_app", event)} className="space-y-2">
              <Field
                label="Title"
                value={notifyTitle}
                onChange={(event) => setNotifyTitle(event.target.value)}
                placeholder="Dashboard notification title"
                maxLength={140}
              />
              <Textarea
                label="Message"
                value={notifyBody}
                onChange={(event) => setNotifyBody(event.target.value)}
                placeholder="Message shown in the client dashboard"
                maxLength={2000}
                rows={3}
              />
              <Button
                type="submit"
                size="sm"
                loading={action.busy}
                disabled={notifyTitle.trim().length < 3 || notifyBody.trim().length < 3}
                className="w-full"
              >
                <Icon name="Bell" size={14} /> Send dashboard notification
              </Button>
            </form>
          )}

          {panel === "email" && (
            <form onSubmit={(event) => sendMessage("email", event)} className="space-y-2">
              <Field
                label="Subject"
                value={notifyTitle}
                onChange={(event) => setNotifyTitle(event.target.value)}
                placeholder="Demo email subject"
                maxLength={140}
              />
              <Textarea
                label="Message"
                value={notifyBody}
                onChange={(event) => setNotifyBody(event.target.value)}
                placeholder="Demo email body"
                maxLength={2000}
                rows={3}
              />
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                loading={action.busy}
                disabled={notifyTitle.trim().length < 3 || notifyBody.trim().length < 3}
                className="w-full"
              >
                <Icon name="Mail" size={14} /> Queue demo email
              </Button>
              <p className="text-[0.64rem] leading-relaxed text-muted">
                No external email is sent. The message is recorded through the demo notification sink
                and audit log.
              </p>
            </form>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => open(item.id)}
              className="flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-line hover:bg-white/[0.03]"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand-soft ring-1 ring-brand/20">
                <Icon name={item.icon} size={14} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[0.78rem] font-semibold text-white">{item.label}</span>
                <span className="block truncate text-[0.66rem] text-muted">{item.hint}</span>
              </span>
              <Icon name="ChevronRight" size={13} className="ml-auto shrink-0 text-muted" />
            </button>
          ))}

          <div className="my-2 border-t border-line/70" />

          <ButtonLink href={`/admin/users/${userId}`} variant="outline" size="sm" className="w-full">
            <Icon name="Eye" size={14} /> View full profile
          </ButtonLink>
          <ImpersonateButton userId={userId} label={`Login as ${userEmail}`} />

          <Link
            href="/admin/audit"
            className="flex items-center justify-center gap-1.5 py-1.5 text-[0.7rem] font-medium text-muted hover:text-white"
          >
            <Icon name="ScrollText" size={12} /> Open audit log
            <Icon name="ArrowUpRight" size={11} />
          </Link>
        </div>
      )}
    </div>
  );
}
