"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";

const STORAGE_KEY = "fm_pending_verification";

export function VerifyEmailForm() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const pending = JSON.parse(raw) as { email?: string; token?: string };
      if (typeof pending.email === "string") setEmail(pending.email);
      if (typeof pending.token === "string" && pending.token) {
        setToken(pending.token);
        setNotice("Your one-time demo token is ready below. No email was sent.");
      }
    } catch {
      // Ignore malformed demo state; the form still works with manual entry.
    }
  }, []);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "We could not verify this token");
        setLoading(false);
        return;
      }
      sessionStorage.removeItem(STORAGE_KEY);
      setVerified(true);
      setNotice("Your email is verified. You can now sign in.");
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setError("");
    if (!email.includes("@")) {
      setError("Enter the email address you registered with first.");
      return;
    }
    setResending(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "We could not issue a new token");
        return;
      }
      if (typeof data.verificationToken === "string" && data.verificationToken) {
        setToken(data.verificationToken);
        rememberFor(data.verificationToken);
        setNotice("A fresh one-time demo token is ready below. No email was sent.");
      } else {
        setNotice("If that account is pending verification, a new link was issued.");
      }
    } catch {
      setError("Network error — please try again");
    } finally {
      setResending(false);
    }
  }

  function rememberFor(nextToken: string) {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ email, token: nextToken }));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(token);
      setNotice("Token copied to clipboard.");
    } catch {
      setError("Select and copy the token manually.");
    }
  }

  if (verified) {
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
    <form onSubmit={verify} className="space-y-4">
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
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        icon={<Icon name="Mail" size={16} />}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <div>
        <Field
          label="One-time demo token"
          name="token"
          placeholder="Paste the token from your demo notification"
          icon={<Icon name="ShieldCheck" size={16} />}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          required
        />
        <div className="mt-2 flex gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={copy} disabled={!token}>
            <Icon name="Copy" size={14} /> Copy
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={resend} loading={resending}>
            <Icon name="RefreshCw" size={14} /> New token
          </Button>
        </div>
      </div>

      <Button type="submit" size="lg" className="w-full" loading={loading}>
        Verify email <Icon name="ArrowRight" size={17} />
      </Button>
      <p className="text-center text-[0.72rem] text-muted">
        This is a demo environment. No email is sent — the token is shown on screen.
      </p>
    </form>
  );
}
