"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";

type Stage = "idle" | "setup" | "enabled";

export function TwoFactorPanel({ enabled }: { enabled: boolean }) {
  const [stage, setStage] = useState<Stage>(enabled ? "enabled" : "idle");
  const [secret, setSecret] = useState("");
  const [qr, setQr] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function beginSetup() {
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth/2fa/setup", { method: "GET" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Unable to start setup");
        setLoading(false);
        return;
      }
      setSecret(data.secret);
      setQr(data.qrDataUrl);
      setStage("setup");
    } catch {
      setError("Network error — please try again");
    }
    setLoading(false);
  }

  async function confirmEnable(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth/2fa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Unable to verify code");
        setLoading(false);
        return;
      }
      setStage("enabled");
      setNotice("Two-factor authentication is now required for your account.");
      setCode("");
    } catch {
      setError("Network error — please try again");
    }
    setLoading(false);
  }

  async function disable(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Unable to disable 2FA");
        setLoading(false);
        return;
      }
      setStage("idle");
      setPassword("");
      setNotice("Two-factor authentication has been disabled.");
    } catch {
      setError("Network error — please try again");
    }
    setLoading(false);
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 px-3.5 py-2.5 text-[0.78rem] text-rose">
          <Icon name="AlertCircle" size={15} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-teal/30 bg-teal/10 px-3.5 py-2.5 text-[0.78rem] text-teal">
          <Icon name="CheckCircle2" size={15} className="mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {stage === "idle" && (
        <>
          <div className="flex items-start gap-3 rounded-xl border border-gold/20 bg-gold/[0.06] px-3.5 py-3">
            <Icon name="AlertCircle" size={16} className="mt-0.5 shrink-0 text-gold" />
            <p className="text-[0.76rem] leading-relaxed text-gold/90">
              Two-factor authentication is currently <strong>off</strong>. Enable it to protect
              privileged actions even if your password is compromised.
            </p>
          </div>
          <Button onClick={beginSetup} loading={loading} className="w-full">
            <Icon name="Smartphone" size={16} /> Enable two-factor authentication
          </Button>
        </>
      )}

      {stage === "setup" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            <div className="mx-auto rounded-xl border border-line bg-white p-2">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="Authenticator QR code" width={180} height={180} />
              ) : (
                <div className="h-[180px] w-[180px] animate-pulse rounded bg-slate-200" />
              )}
            </div>
            <div>
              <p className="text-[0.82rem] font-semibold text-white">1. Scan the QR code</p>
              <p className="mt-1 text-[0.74rem] leading-relaxed text-muted">
                Use Google Authenticator, 1Password, Authy or any TOTP app. Can&apos;t scan? Enter
                this secret manually:
              </p>
              <code className="mt-2 block break-all rounded-lg border border-line bg-ink-2 px-2.5 py-2 text-[0.7rem] text-brand-soft">
                {secret}
              </code>
            </div>
          </div>

          <form onSubmit={confirmEnable} className="space-y-3">
            <p className="text-[0.82rem] font-semibold text-white">2. Enter the 6-digit code</p>
            <Field
              label="Authentication code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="tabular tracking-[0.35em]"
              required
            />
            <div className="flex gap-2">
              <Button type="submit" loading={loading} disabled={code.length !== 6}>
                <Icon name="ShieldCheck" size={16} /> Verify & enable
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStage("idle");
                  setCode("");
                  setError("");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      {stage === "enabled" && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-teal/25 bg-teal/[0.07] px-3.5 py-3">
            <Icon name="ShieldCheck" size={17} className="mt-0.5 shrink-0 text-teal" />
            <div>
              <p className="text-[0.8rem] font-semibold text-teal">Two-factor authentication is on</p>
              <p className="mt-0.5 text-[0.72rem] text-teal/80">
                Sign-in requires a rotating code from your authenticator app.
              </p>
            </div>
          </div>

          <form onSubmit={disable} className="space-y-3 rounded-xl border border-line bg-ink-2/50 p-3.5">
            <p className="text-[0.78rem] font-semibold text-white">Disable 2FA</p>
            <p className="text-[0.7rem] text-muted">
              Confirm your password to remove the second factor. This action is audited.
            </p>
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Button type="submit" variant="danger" size="sm" loading={loading}>
              Disable 2FA
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
