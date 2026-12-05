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
      const pending = JSON.parse(raw) as { token?: string };
      if (typeof pending.token === "string" && pending.token) {
        setToken(pending.token);
        setNotice("Your one-time reset code is ready below.");
      }
    } catch {
      // Ignore malformed recovery state; manual code entry still works.
    }
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (token.trim().length < 20) {
      setError("Enter the one-time reset code.");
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

      <Field
        label="One-time reset code"
        name="token"
        placeholder="Enter the code from your reset message"
        icon={<Icon name="ShieldCheck" size={16} />}
        value={token}
        onChange={(e) => setToken(e.target.value)}
        required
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
        Need a new code?{" "}
        <Link href="/forgot-password" className="text-brand-soft hover:underline">
          Start again
        </Link>
      </p>
    </form>
  );
}
