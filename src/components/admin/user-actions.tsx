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
import { INSTRUMENTS } from "@/lib/market";
import { formatDateTime } from "@/lib/utils";

const STATUSES = ["pending_verification", "active", "restricted", "suspended", "closed"];

type Panel =
  | null
  | "account"
  | "edit"
  | "sessions"
  | "ban"
  | "credit"
  | "upgradeSignal"
  | "upgradePlan"
  | "signalStrength"
  | "demoTrade"
  | "tradesRequired"
  | "withdrawalCode"
  | "planHistory"
  | "referral"
  | "clear"
  | "reset"
  | "notify"
  | "email"
  | "delete";

type ControlPanel = Extract<
  Panel,
  "upgradeSignal" | "upgradePlan" | "signalStrength" | "tradesRequired" | "withdrawalCode"
>;

const CONTROL_PANELS: ControlPanel[] = [
  "upgradeSignal",
  "upgradePlan",
  "signalStrength",
  "tradesRequired",
  "withdrawalCode",
];

const DURATIONS = [
  { label: "1 minute", value: 60 },
  { label: "5 minutes", value: 300 },
  { label: "15 minutes", value: 900 },
  { label: "30 minutes", value: 1800 },
  { label: "1 hour", value: 3600 },
];

type UserSession = {
  id: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  active: boolean;
};

type UserControlsState = {
  upgradeSignal: boolean;
  upgradePlan: boolean;
  signalStrength: number;
  tradesRequiredForWithdrawal: number;
  withdrawalCodeRequired: boolean;
  withdrawalCodeIssuedAt: string | null;
};

type UserProfile = {
  firstName: string;
  lastName: string;
  displayName: string;
  phone: string | null;
  country: string | null;
};

function isControlPanel(panel: Panel): panel is ControlPanel {
  return panel !== null && (CONTROL_PANELS as Panel[]).includes(panel);
}

export function UserActions({
  userId,
  userEmail,
  status,
  notes,
  canWrite,
  compact = false,
  profile,
}: {
  userId: string;
  userEmail: string;
  status: string;
  notes: string;
  canWrite: boolean;
  compact?: boolean;
  profile?: UserProfile;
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

  const [edit, setEdit] = useState({
    email: userEmail,
    firstName: profile?.firstName ?? "",
    lastName: profile?.lastName ?? "",
    displayName: profile?.displayName ?? "",
    phone: profile?.phone ?? "",
    country: profile?.country ?? "",
  });

  const [controls, setControls] = useState<UserControlsState | null>(null);
  const [controlsError, setControlsError] = useState<string | null>(null);
  const [signalStrength, setSignalStrength] = useState("0");
  const [tradesRequired, setTradesRequired] = useState("0");
  const [withdrawalCode, setWithdrawalCode] = useState("");

  const [demoTrade, setDemoTrade] = useState({
    symbol: INSTRUMENTS[0]?.symbol ?? "BTC",
    direction: "buy" as "buy" | "sell",
    amount: "100",
    leverage: "1",
    durationSeconds: "300",
    outcome: "win" as "win" | "loss",
  });
  const [planHistory, setPlanHistory] = useState({
    planId: "",
    amount: "1000",
    durationDays: "",
    status: "active" as "active" | "matured",
    note: "",
  });
  const [referral, setReferral] = useState({ referrer: "", bonus: "50", note: "" });
  const [clearConfirmation, setClearConfirmation] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");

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
        if (active) setSessionsError("Network error ΓÇö please try again.");
      }
    })();
    return () => {
      active = false;
    };
  }, [panel, userId]);

  useEffect(() => {
    if (!isControlPanel(panel)) return;
    let active = true;
    setControls(null);
    setControlsError(null);
    void (async () => {
      try {
        const response = await fetch(`/api/admin/users/${userId}/controls`, { cache: "no-store" });
        const json = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok || !json.controls) {
          setControlsError(json.error ?? "Could not load account controls.");
          return;
        }
        const next = json.controls as UserControlsState;
        setControls(next);
        setSignalStrength(String(next.signalStrength));
        setTradesRequired(String(next.tradesRequiredForWithdrawal));
      } catch {
        if (active) setControlsError("Network error ΓÇö please try again.");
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

  function applyControls(data: Record<string, unknown>) {
    const next = data.controls as UserControlsState | undefined;
    if (!next) return;
    setControls(next);
    setSignalStrength(String(next.signalStrength));
    setTradesRequired(String(next.tradesRequiredForWithdrawal));
    setWithdrawalCode("");
  }

  function saveControls(patch: Record<string, unknown>, success: string) {
    void action.run<Record<string, unknown>>(
      `/api/admin/users/${userId}/controls`,
      { method: "PUT", body: JSON.stringify(patch) },
      { success, reason: `Update account controls for ${userEmail}`, onSuccess: applyControls },
    );
  }

  function removeSignalStrength() {
    if (!controls || controls.signalStrength <= 0) return;
    setSignalStrength("0");
    saveControls({ signalStrength: 0 }, "Signal strength removed.");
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

  function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    const patch: Record<string, unknown> = {};
    if (edit.email.trim().toLowerCase() !== userEmail) patch.email = edit.email.trim();
    if (edit.firstName.trim() && edit.firstName !== profile?.firstName) patch.firstName = edit.firstName.trim();
    if (edit.lastName.trim() && edit.lastName !== profile?.lastName) patch.lastName = edit.lastName.trim();
    if (edit.displayName !== (profile?.displayName ?? "")) patch.displayName = edit.displayName.trim();
    if ((edit.phone || null) !== (profile?.phone ?? null)) patch.phone = edit.phone.trim() || null;
    if ((edit.country || null) !== (profile?.country ?? null)) patch.country = edit.country.trim() || null;
    if (Object.keys(patch).length === 0) {
      action.setNotice({ tone: "info", title: "No changes", message: "Edit a field before saving." });
      return;
    }
    void action.run(
      `/api/admin/users/${userId}`,
      { method: "PATCH", body: JSON.stringify(patch) },
      {
        success: "Profile details saved. Email changes require re-verification and sign out the client.",
        reason: `Edit profile for ${userEmail}`,
      },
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

  function enterDemoTrade(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(demoTrade.amount);
    if (!Number.isFinite(value) || value < 10 || value > 25_000) return;
    void action.run(
      `/api/admin/users/${userId}/demo-trade`,
      {
        method: "POST",
        body: JSON.stringify({
          symbol: demoTrade.symbol,
          direction: demoTrade.direction,
          amount: value,
          leverage: Number(demoTrade.leverage),
          durationSeconds: Number(demoTrade.durationSeconds),
          outcome: demoTrade.outcome,
        }),
      },
      {
        success: "Trade recorded with the selected outcome.",
        reason: `Enter ${demoTrade.outcome} trade for ${userEmail}`,
      },
    );
  }

  function addPlanHistory(event: React.FormEvent) {
    event.preventDefault();
    if (!planHistory.planId.trim() || Number(planHistory.amount) <= 0) return;
    void action.run(
      `/api/admin/users/${userId}/plan-history`,
      {
        method: "POST",
        body: JSON.stringify({
          planId: planHistory.planId.trim(),
          amount: Number(planHistory.amount),
          ...(planHistory.durationDays ? { durationDays: Number(planHistory.durationDays) } : {}),
          status: planHistory.status,
          note: planHistory.note.trim(),
        }),
      },
      {
        success: "Plan history added.",
        reason: `Add plan history for ${userEmail}`,
      },
    );
  }

  function addReferral(event: React.FormEvent) {
    event.preventDefault();
    if (referral.referrer.trim().length < 3 || Number(referral.bonus) <= 0) return;
    void action.run(
      `/api/admin/users/${userId}/referral`,
      {
        method: "POST",
        body: JSON.stringify({
          referrer: referral.referrer.trim(),
          bonus: Number(referral.bonus),
          note: referral.note.trim(),
        }),
      },
      {
        success: "Referral linked and bonus credited to the referrer.",
        reason: `Add referral for ${userEmail}`,
      },
    );
  }

  function clearAccount() {
    if (clearConfirmation !== "CLEAR") return;
    void action.run(
      `/api/admin/users/${userId}/clear-account`,
      {
        method: "POST",
        body: JSON.stringify({ confirmation: "CLEAR" }),
      },
      {
        success: "Trading balances and trade history cleared. Ledger, deposit and audit history retained.",
        reason: `Clear trading account ${userEmail}`,
      },
    );
  }

  function deleteAccount() {
    if (deleteConfirmation !== "DELETE") return;
    void action.run(
      `/api/admin/users/${userId}`,
      {
        method: "DELETE",
        body: JSON.stringify({ confirmation: "DELETE" }),
      },
      {
        success: "Account anonymized and access disabled. Audit and ledger history retained.",
        reason: `Delete account ${userEmail}`,
      },
    );
  }

  function resetPassword() {
    setTempPassword(null);
    void action.run<{ password?: string }>(
      `/api/admin/users/${userId}/reset-password`,
      { method: "POST" },
      {
        success: "Temporary password generated. Copy it now ΓÇö it will not be shown again.",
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
        reason: `${channel === "email" ? "Send email to" : "Notify"} ${userEmail}`,
        onSuccess: (data) => {
          if (typeof data.message === "string") {
            action.setNotice({ tone: "success", title: "Done", message: data.message });
          }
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
    icon:
      | "UserCog"
      | "History"
      | "Shield"
      | "Coins"
      | "Zap"
      | "Gauge"
      | "CandlestickChart"
      | "ClipboardList"
      | "Lock"
      | "Receipt"
      | "Gift"
      | "AlertCircle"
      | "Bell"
      | "Mail";
  }> = [
    { id: "account", label: "Account status & notes", hint: "Change status or edit internal notes", icon: "UserCog" },
    { id: "edit", label: "Edit", hint: "Name, email, phone or country", icon: "UserCog" },
    { id: "sessions", label: "Login Activity", hint: "Review active and past client sessions", icon: "History" },
    { id: "ban", label: "Ban / Disable Account", hint: "Suspend access and revoke sessions", icon: "Shield" },
    { id: "credit", label: "Credit/Debit", hint: "Apply a ledger adjustment with dual control", icon: "Coins" },
    { id: "upgradeSignal", label: "Turn on Upgrade Signal status", hint: "Trading gate status", icon: "Zap" },
    { id: "upgradePlan", label: "Turn on Upgrade Plan status", hint: "Withdrawal gate status", icon: "Zap" },
    { id: "signalStrength", label: "Signal Strength", hint: "Admin-set percentage shown to the client", icon: "Gauge" },
    { id: "tradesRequired", label: "Set Number of trade for Withdrawal", hint: "Trades required before withdrawal", icon: "ClipboardList" },
    { id: "withdrawalCode", label: "Set Withdrawal Code for client", hint: "Admin-issued 6-digit code", icon: "Lock" },
    { id: "demoTrade", label: "Trade for this client", hint: "Enter a trade outcome", icon: "CandlestickChart" },
    { id: "planHistory", label: "Add Plan History", hint: "Record a plan subscription", icon: "Receipt" },
    { id: "referral", label: "Add Referral", hint: "Link a referrer and credit a bonus", icon: "Gift" },
    { id: "clear", label: "Clear Account", hint: "Zero trading balances and clear trade history", icon: "AlertCircle" },
    { id: "reset", label: "Reset Password", hint: "Generate a one-time temporary password", icon: "Lock" },
    { id: "notify", label: "Notify User dashboard", hint: "Create an in-app notification", icon: "Bell" },
    { id: "email", label: "Send Email", hint: "Record a message in the notification sink", icon: "Mail" },
    { id: "delete", label: "Delete ΓÇª", hint: "Anonymize account and preserve audit history", icon: "AlertCircle" },
  ];

  return (
    <div className="space-y-3">
      <ActionFeedback action={action} />

      {panel ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2">
            <button
              type="button"
              onClick={() => setPanel(null)}
              className="inline-flex items-center gap-1.5 text-[0.72rem] font-medium text-muted hover:text-fg"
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
                  placeholder="Compliance context, contact history, review outcomesΓÇª"
                />
              )}
              <Button type="submit" size="sm" loading={action.busy} className="w-full">
                <Icon name="Check" size={14} /> Save account
              </Button>
            </form>
          )}

          {panel === "edit" && (
            <form onSubmit={saveEdit} className="space-y-2">
              <p className="text-[0.7rem] leading-relaxed text-muted">
                Profile edits only. Changing email resets verification and signs out the client.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Field label="First name" value={edit.firstName} onChange={(e) => setEdit({ ...edit, firstName: e.target.value })} maxLength={60} />
                <Field label="Last name" value={edit.lastName} onChange={(e) => setEdit({ ...edit, lastName: e.target.value })} maxLength={60} />
              </div>
              <Field label="Display name" value={edit.displayName} onChange={(e) => setEdit({ ...edit, displayName: e.target.value })} maxLength={80} />
              <Field label="Email" type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} maxLength={254} />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Field label="Phone" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} maxLength={40} />
                <Field label="Country" value={edit.country} onChange={(e) => setEdit({ ...edit, country: e.target.value })} maxLength={80} />
              </div>
              <Button type="submit" size="sm" loading={action.busy} className="w-full">
                <Icon name="UserCog" size={14} /> Save profile
              </Button>
            </form>
          )}

          {panel === "sessions" && (
            <div className="space-y-3">
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {sessions === null && <p className="text-[0.74rem] text-muted">Loading login activityΓÇª</p>}
                {sessionsError && <p className="text-[0.74rem] text-rose">{sessionsError}</p>}
                {sessions?.length === 0 && <p className="text-[0.74rem] text-muted">No client sessions recorded.</p>}
                {sessions?.map((session) => (
                  <div key={session.id} className="rounded-lg border border-line bg-ink-2/40 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[0.73rem] font-semibold text-fg">{session.ip ?? "Unknown IP"}</span>
                      <Badge tone={session.active ? "teal" : "neutral"}>{session.active ? "Active" : "Ended"}</Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[0.66rem] text-muted" title={session.userAgent ?? undefined}>
                      {session.userAgent ?? "Unknown device"}
                    </p>
                    <p className="mt-0.5 text-[0.64rem] text-muted">
                      {formatDateTime(session.createdAt)} ┬╖ expires {formatDateTime(session.expiresAt)}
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
              <Field label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason for suspension" maxLength={500} />
              <Button type="button" size="sm" variant="danger" loading={action.busy} disabled={reason.trim().length < 8} onClick={banAccount} className="w-full">
                <Icon name="Shield" size={14} /> Suspend account
              </Button>
            </div>
          )}

          {panel === "credit" && (
            <form onSubmit={adjustBalance} className="space-y-2">
              <Select label="Direction" value={direction} onChange={(event) => setDirection(event.target.value as "credit" | "debit")}>
                <option value="credit">Credit ΓÇö add balance</option>
                <option value="debit">Debit ΓÇö remove balance</option>
              </Select>
              <Field label="Amount (USD)" type="number" min="0.01" max="1000000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
              <Field label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="At least 8 characters" maxLength={500} />
              <Button type="submit" size="sm" loading={action.busy} disabled={!Number.isFinite(Number(amount)) || Number(amount) <= 0 || reason.trim().length < 8} className="w-full">
                <Icon name="Coins" size={14} /> Submit adjustment
              </Button>
              <p className="text-[0.64rem] leading-relaxed text-muted">
                Uses the double-entry ledger. Large adjustments require a second staff approval.
              </p>
            </form>
          )}

          {isControlPanel(panel) && (
            <div className="space-y-3">
              {controlsError && <p className="text-[0.74rem] text-rose">{controlsError}</p>}
              {controls === null && !controlsError && (
                <p className="text-[0.74rem] text-muted">Loading account controlsΓÇª</p>
              )}

              {controls && panel === "upgradeSignal" && (
                <div className="space-y-2">
                  <p className="text-[0.74rem] leading-relaxed text-soft">
                    Current state: <strong className="text-fg">{controls.upgradeSignal ? "on" : "off"}</strong>.
                    When on, new trades are blocked for this account.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant={controls.upgradeSignal ? "secondary" : "danger"}
                    loading={action.busy}
                    onClick={() => saveControls({ upgradeSignal: !controls.upgradeSignal }, `Upgrade signal notice turned ${controls.upgradeSignal ? "off" : "on"}.`)}
                    className="w-full"
                  >
                    <Icon name="Zap" size={14} />
                    {controls.upgradeSignal ? "Turn off Upgrade Signal status" : "Turn on Upgrade Signal status"}
                  </Button>
                </div>
              )}

              {controls && panel === "upgradePlan" && (
                <div className="space-y-2">
                  <p className="text-[0.74rem] leading-relaxed text-soft">
                    Current state: <strong className="text-fg">{controls.upgradePlan ? "on" : "off"}</strong>.
                    When on, withdrawals are blocked for this account.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant={controls.upgradePlan ? "secondary" : "danger"}
                    loading={action.busy}
                    onClick={() => saveControls({ upgradePlan: !controls.upgradePlan }, `Upgrade plan notice turned ${controls.upgradePlan ? "off" : "on"}.`)}
                    className="w-full"
                  >
                    <Icon name="Zap" size={14} />
                    {controls.upgradePlan ? "Turn off Upgrade Plan status" : "Turn on Upgrade Plan status"}
                  </Button>
                </div>
              )}

              {controls && panel === "signalStrength" && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const value = Number(signalStrength);
                    if (!Number.isFinite(value) || value < 0 || value > 100) return;
                    saveControls({ signalStrength: value }, `Signal strength set to ${value}%.`);
                  }}
                  className="space-y-2"
                >
                  <p className="text-[0.74rem] leading-relaxed text-soft">
                    Current value: <strong className="text-fg">{controls.signalStrength}%</strong>.
                    Set to 0 to hide it from the client.
                  </p>
                  <Field
                    label="Signal strength (%)"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={signalStrength}
                    onChange={(event) => setSignalStrength(event.target.value)}
                    hint="Display value only ΓÇö not a performance claim."
                  />
                  <Button type="submit" size="sm" loading={action.busy} className="w-full">
                    <Icon name="Gauge" size={14} /> Save signal strength
                  </Button>
                  {controls.signalStrength > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      loading={action.busy}
                      onClick={removeSignalStrength}
                      className="w-full"
                    >
                      <Icon name="Trash2" size={14} /> Remove signal strength
                    </Button>
                  )}
                </form>
              )}

              {controls && panel === "tradesRequired" && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const value = Number(tradesRequired);
                    if (!Number.isInteger(value) || value < 0 || value > 1000) return;
                    saveControls({ tradesRequiredForWithdrawal: value }, `Withdrawal trade requirement set to ${value}.`);
                  }}
                  className="space-y-2"
                >
                  <Field
                    label="Completed trades required"
                    type="number"
                    min={0}
                    max={1000}
                    step={1}
                    value={tradesRequired}
                    onChange={(event) => setTradesRequired(event.target.value)}
                    hint="Use 0 to remove the requirement."
                  />
                  <Button type="submit" size="sm" loading={action.busy} className="w-full">
                    <Icon name="ClipboardList" size={14} /> Save requirement
                  </Button>
                </form>
              )}

              {controls && panel === "withdrawalCode" && (
                <div className="space-y-2">
                  <p className="text-[0.74rem] leading-relaxed text-soft">
                    Current state: <strong className="text-fg">{controls.withdrawalCodeRequired ? "code required" : "no code required"}</strong>.
                    {controls.withdrawalCodeIssuedAt ? ` Issued ${formatDateTime(controls.withdrawalCodeIssuedAt)}.` : ""}
                  </p>
                  <Field
                    label="New 6-digit code"
                    value={withdrawalCode}
                    onChange={(event) => setWithdrawalCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    inputMode="numeric"
                    maxLength={6}
                  />
                  <Button
                    type="button"
                    size="sm"
                    loading={action.busy}
                    disabled={withdrawalCode.length !== 6}
                    onClick={() => saveControls({ withdrawalCode }, "Withdrawal code set.")}
                    className="w-full"
                  >
                    <Icon name="Lock" size={14} /> Set code
                  </Button>
                  {controls.withdrawalCodeRequired && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={action.busy}
                      onClick={() => saveControls({ withdrawalCode: "" }, "Withdrawal code cleared.")}
                      className="w-full"
                    >
                      Clear existing code
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          {panel === "demoTrade" && (
            <form onSubmit={enterDemoTrade} className="space-y-2">

              <Select label="Asset" value={demoTrade.symbol} onChange={(e) => setDemoTrade({ ...demoTrade, symbol: e.target.value })}>
                {INSTRUMENTS.map((instrument) => (
                  <option key={instrument.symbol} value={instrument.symbol}>{instrument.symbol} ΓÇö {instrument.name}</option>
                ))}
              </Select>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Select label="Direction" value={demoTrade.direction} onChange={(e) => setDemoTrade({ ...demoTrade, direction: e.target.value as "buy" | "sell" })}>
                  <option value="buy">Buy</option>
                  <option value="sell">Sell</option>
                </Select>
                <Select label="Outcome" value={demoTrade.outcome} onChange={(e) => setDemoTrade({ ...demoTrade, outcome: e.target.value as "win" | "loss" })}>
                  <option value="win">Win</option>
                  <option value="loss">Loss</option>
                </Select>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Field label="Amount (USD)" type="number" min={10} max={25000} value={demoTrade.amount} onChange={(e) => setDemoTrade({ ...demoTrade, amount: e.target.value })} />
                <Select label="Leverage" value={demoTrade.leverage} onChange={(e) => setDemoTrade({ ...demoTrade, leverage: e.target.value })}>
                  {[1, 2, 5, 10, 25, 50, 100].map((x) => <option key={x} value={x}>{x}x</option>)}
                </Select>
              </div>
              <Select label="Duration" value={demoTrade.durationSeconds} onChange={(e) => setDemoTrade({ ...demoTrade, durationSeconds: e.target.value })}>
                {DURATIONS.map((duration) => <option key={duration.value} value={duration.value}>{duration.label}</option>)}
              </Select>
              <Button type="submit" size="sm" loading={action.busy} className="w-full">
                <Icon name="CandlestickChart" size={14} /> Record trade
              </Button>
            </form>
          )}

          {panel === "planHistory" && (
            <form onSubmit={addPlanHistory} className="space-y-2">
              <p className="text-[0.68rem] leading-relaxed text-muted">
                Adds a subscription record for this account.
              </p>
              <Field label="Plan ID" value={planHistory.planId} onChange={(e) => setPlanHistory({ ...planHistory, planId: e.target.value })} placeholder="p1111111-ΓÇª" maxLength={120} required />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Field label="Amount (USD)" type="number" min={1} max={5000000} value={planHistory.amount} onChange={(e) => setPlanHistory({ ...planHistory, amount: e.target.value })} />
                <Field label="Duration days" type="number" min={1} max={3650} value={planHistory.durationDays} onChange={(e) => setPlanHistory({ ...planHistory, durationDays: e.target.value })} placeholder="Plan default" />
              </div>
              <Select label="Status" value={planHistory.status} onChange={(e) => setPlanHistory({ ...planHistory, status: e.target.value as "active" | "matured" })}>
                <option value="active">Active</option>
                <option value="matured">Matured</option>
              </Select>
              <Field label="Note" value={planHistory.note} onChange={(e) => setPlanHistory({ ...planHistory, note: e.target.value })} maxLength={500} placeholder="Optional admin note" />
              <Button type="submit" size="sm" loading={action.busy} disabled={!planHistory.planId.trim()} className="w-full">
                <Icon name="Receipt" size={14} /> Add plan history
              </Button>
            </form>
          )}

          {panel === "referral" && (
            <form onSubmit={addReferral} className="space-y-2">
              <p className="text-[0.68rem] leading-relaxed text-muted">
                Links this client to a referrer and credits the bonus to the referrer.
              </p>
              <Field label="Referrer ID, email or code" value={referral.referrer} onChange={(e) => setReferral({ ...referral, referrer: e.target.value })} maxLength={120} required />
              <Field label="Bonus (USD)" type="number" min={1} max={1000000} value={referral.bonus} onChange={(e) => setReferral({ ...referral, bonus: e.target.value })} />
              <Field label="Note" value={referral.note} onChange={(e) => setReferral({ ...referral, note: e.target.value })} maxLength={500} placeholder="Optional admin note" />
              <Button type="submit" size="sm" loading={action.busy} disabled={referral.referrer.trim().length < 3} className="w-full">
                <Icon name="Gift" size={14} /> Add referral
              </Button>
            </form>
          )}

          {panel === "clear" && (
            <div className="space-y-2">
              <p className="text-[0.74rem] leading-relaxed text-soft">
                Zeroes trading and cash balances and deletes trade history. Deposit, ledger and
                audit records are retained.
              </p>
              <Field label="Type CLEAR to confirm" value={clearConfirmation} onChange={(e) => setClearConfirmation(e.target.value)} maxLength={10} />
              <Button type="button" size="sm" variant="danger" loading={action.busy} disabled={clearConfirmation !== "CLEAR"} onClick={clearAccount} className="w-full">
                <Icon name="AlertCircle" size={14} /> Clear account
              </Button>
            </div>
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
                    Temporary password ΓÇö copy now
                  </p>
                  <code className="block break-all text-[0.8rem] font-semibold text-fg">{tempPassword}</code>
                  <Button type="button" size="sm" variant="secondary" onClick={() => void copyPassword()} className="w-full">
                    <Icon name={copied ? "Check" : "Copy"} size={13} /> {copied ? "Copied" : "Copy password"}
                  </Button>
                </div>
              )}
            </div>
          )}

          {panel === "notify" && (
            <form onSubmit={(event) => sendMessage("in_app", event)} className="space-y-2">
              <Field label="Title" value={notifyTitle} onChange={(event) => setNotifyTitle(event.target.value)} placeholder="Dashboard notification title" maxLength={140} />
              <Textarea label="Message" value={notifyBody} onChange={(event) => setNotifyBody(event.target.value)} placeholder="Message shown in the client dashboard" maxLength={2000} rows={3} />
              <Button type="submit" size="sm" loading={action.busy} disabled={notifyTitle.trim().length < 3 || notifyBody.trim().length < 3} className="w-full">
                <Icon name="Bell" size={14} /> Send dashboard notification
              </Button>
            </form>
          )}

          {panel === "email" && (
            <form onSubmit={(event) => sendMessage("email", event)} className="space-y-2">
              <Field label="Subject" value={notifyTitle} onChange={(event) => setNotifyTitle(event.target.value)} placeholder="Email subject" maxLength={140} />
              <Textarea label="Message" value={notifyBody} onChange={(event) => setNotifyBody(event.target.value)} placeholder="Email body" maxLength={2000} rows={3} />
              <Button type="submit" size="sm" variant="secondary" loading={action.busy} disabled={notifyTitle.trim().length < 3 || notifyBody.trim().length < 3} className="w-full">
                <Icon name="Mail" size={14} /> Queue email
              </Button>
              <p className="text-[0.64rem] leading-relaxed text-muted">
                The message is recorded in the notification sink and audit log.
              </p>
            </form>
          )}

          {panel === "delete" && (
            <div className="space-y-2">
              <p className="text-[0.74rem] leading-relaxed text-rose">
                This anonymizes the account, disables sign-in and preserves ledger, deposit and audit
                history. It cannot be undone from the portal.
              </p>
              <Field label="Type DELETE to confirm" value={deleteConfirmation} onChange={(e) => setDeleteConfirmation(e.target.value)} maxLength={10} />
              <Button type="button" size="sm" variant="danger" loading={action.busy} disabled={deleteConfirmation !== "DELETE"} onClick={deleteAccount} className="w-full">
                <Icon name="AlertCircle" size={14} /> Delete account
              </Button>
            </div>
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
                <span className="block truncate text-[0.78rem] font-semibold text-fg">{item.label}</span>
                <span className="block truncate text-[0.66rem] text-muted">{item.hint}</span>
              </span>
              <Icon name="ChevronRight" size={13} className="ml-auto shrink-0 text-muted" />
            </button>
          ))}

          <div className="my-2 border-t border-line/70" />

          <ButtonLink href={`/admin/users/${userId}`} variant="outline" size="sm" className="w-full">
            <Icon name="Eye" size={14} /> View full profile
          </ButtonLink>
          <ImpersonateButton userId={userId} label={`Login as ΓÇª ${userEmail}`} />

          <Link
            href="/admin/audit"
            className="flex items-center justify-center gap-1.5 py-1.5 text-[0.7rem] font-medium text-muted hover:text-fg"
          >
            <Icon name="ScrollText" size={12} /> Open audit log
            <Icon name="ArrowUpRight" size={11} />
          </Link>
        </div>
      )}
    </div>
  );
}
