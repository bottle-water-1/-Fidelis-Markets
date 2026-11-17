"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";

type Method = "password" | "totp";

export function StepUpDialog({
  open,
  reason,
  onClose,
  onSuccess,
}: {
  open: boolean;
  reason?: string;
  onClose: () => void;
  onSuccess?: () => void | Promise<void>;
}) {
  const [method, setMethod] = useState<Method>("password");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPassword("");
    setCode("");
    setMethod("password");
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (method === "password" && !password) {
      setError("Enter your staff password.");
      return;
    }
    if (method === "totp" && !/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/admin/auth/step-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          method === "password" ? { method, password } : { method, code },
        ),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) {
        setError(data.error ?? "Verification failed. Try again.");
        return;
      }
      await onSuccess?.();
      onClose();
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close verification dialog"
        onClick={() => !busy && onClose()}
        className="absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="step-up-title"
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl"
      >
        <div className="border-b border-line/70 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/12 text-brand-soft ring-1 ring-brand/25">
              <Icon name="ShieldCheck" size={18} />
            </span>
            <div>
              <h2 id="step-up-title" className="font-display text-[1rem] font-bold text-white">
                Confirm it&apos;s you
              </h2>
              <p className="mt-0.5 text-[0.76rem] leading-relaxed text-muted">
                This action requires fresh verification. Your session stays signed in.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4 p-5">
          {reason && (
            <p className="rounded-lg border border-line bg-ink-2/60 px-3 py-2 text-[0.74rem] text-soft">
              <span className="text-muted">Pending action:</span> {reason}
            </p>
          )}

          <Select
            label="Verification method"
            value={method}
            onChange={(event) => {
              setMethod(event.target.value as Method);
              setError(null);
            }}
          >
            <option value="password">Staff password</option>
            <option value="totp">Authenticator app (TOTP)</option>
          </Select>

          {method === "password" ? (
            <Field
              autoFocus
              label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Staff password"
              required
            />
          ) : (
            <Field
              autoFocus
              label="6-digit code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              required
            />
          )}

          {error && (
            <p role="alert" className="text-[0.74rem] text-rose">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy}>
              <Icon name="Lock" size={14} /> Verify &amp; continue
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
