"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { passwordIssues } from "@/lib/auth/password";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "fm_pending_password_reset";

export function ResetPasswordForm() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const issues = useMemo(() => passwordIssues(password), [password]);
  const strength = Math.max(0, 4 - issues.length);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const pending = JSON.parse(raw) as { email?: string };
      if (typeof pending.email === "string" && pending.email) {
        setEmail(pending.email);
        setNotice("Enter the 6-digit code sent to your email.");
      }
    } catch {
      // Ignore malformed recovery state; manual entry still works.
    }
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(token.trim())) {
      setError("Enter the 6-digit reset code from your email.");
      return;
    }
    if (issues.length > 0) {
      setError("Choose a stronger password.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "We could not change your password");
        return;
      }
      sessionStorage.removeItem(STORAGE_KEY);
      setNotice("Your password was changed. Sign in with your new password.");
      setDone(true);
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-teal/30 bg-teal/10 px-3.5 py-3 text-[0.8rem] text-teal">
          <Icon name="CheckCircle2" size={16} className="mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
        <Link
          href="/login"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#5c95ff_0%,#3f7bf0_55%,#2f6ae0_100%)] px-5 text-sm font-semibold text-white"
        >
          Continue to sign in <Icon name="ArrowRight" size={16} />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 px-3.5 py-3 text-[0.8rem] text-rose">
          <Icon name="AlertCircle" size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-teal/30 bg-teal/10 px-3.5 py-3 text-[0.8rem] text-teal">
          <Icon name="ShieldCheck" size={16} className="mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {email && (
        <p className="rounded-xl border border-line bg-ink-2/50 px-3.5 py-2.5 text-[0.78rem] text-muted">
          Resetting password for <span className="font-medium text-soft">{email}</span>
        </p>
      )}

      <Field
        label="6-digit reset code"
        name="token"
        inputMode="numeric"
        placeholder="Enter the 6-digit code"
        icon={<Icon name="ShieldCheck" size={16} />}
        value={token}
        onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
        required
        maxLength={6}
      />

      <div>
        <Field
          label="New password"
          name="password"
          type={show ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Create a strong password"
          icon={<Icon name="Lock" size={16} />}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          trailing={
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="text-muted transition-colors hover:text-fg"
              aria-label={show ? "Hide password" : "Show password"}
            >
              <Icon name={show ? "EyeOff" : "Eye"} size={16} />
            </button>
          }
        />
        {password.length > 0 && (
          <div className="mt-2">
            <div className="flex gap-1">
              {[1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors",
                    i <= strength
                      ? strength <= 1
                        ? "bg-rose"
                        : strength === 2
                          ? "bg-gold"
                          : "bg-teal"
                      : "bg-line",
                  )}
                />
              ))}
            </div>
            <ul className="mt-2 space-y-0.5">
              {issues.length === 0 ? (
                <li className="flex items-center gap-1.5 text-[0.7rem] text-teal">
                  <Icon name="Check" size={12} /> Strong password
                </li>
              ) : (
                issues.map((issue) => (
                  <li key={issue} className="flex items-center gap-1.5 text-[0.7rem] text-muted">
                    <span className="h-1 w-1 rounded-full bg-muted" />
                    {issue}
                  </li>
                ))
              )}
            </ul>
          </div>
        )}
      </div>

      <Field
        label="Confirm new password"
        name="confirm"
        type={show ? "text" : "password"}
        autoComplete="new-password"
        placeholder="Repeat your new password"
        icon={<Icon name="Lock" size={16} />}
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        required
      />

      <Button type="submit" size="lg" className="w-full" loading={loading}>
        Set new password <Icon name="ArrowRight" size={17} />
      </Button>

      <p className="text-center text-[0.72rem] text-muted">
        Didn't get a code?{" "}
        <Link href="/forgot-password" className="text-brand-soft hover:underline">
          Send a new one
        </Link>
      </p>
    </form>
  );
}
