"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/dashboard";
  const registered = params.get("registered") === "1";

  const [email, setEmail] = useState(() => params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, ...(code.trim() ? { code: code.trim() } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data?.code === "totp_required" || data?.code === "totp_invalid") {
          setNeedsCode(true);
        }
        setError(data.error ?? "Unable to sign in");
        setLoading(false);
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError("Network error — please try again");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {registered && !error && (
        <div className="flex items-start gap-2 rounded-xl border border-teal/30 bg-teal/10 px-3.5 py-3 text-[0.8rem] text-teal">
          <Icon name="CheckCircle2" size={16} className="mt-0.5 shrink-0" />
          <span>Your account is ready. Sign in to continue.</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 px-3.5 py-3 text-[0.8rem] text-rose">
          <Icon name="AlertCircle" size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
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
        required
      />

      <Field
        label="Password"
        name="password"
        type={show ? "text" : "password"}
        autoComplete="current-password"
        placeholder="Enter your password"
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

      {needsCode && (
        <Field
          label="2FA code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="Enter 6-digit authenticator code"
          icon={<Icon name="ShieldCheck" size={16} />}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
      )}

      <div className="flex items-center justify-between text-[0.78rem]">
        <label className="flex items-center gap-2 text-muted">
          <input type="checkbox" className="h-3.5 w-3.5 rounded border-line-2 bg-ink-2 accent-[#4f8cff]" />
          Remember me
        </label>
        <Link href="/forgot-password" className="font-semibold text-brand-soft hover:underline">
          Forgot password?
        </Link>
      </div>

      <Button type="submit" size="lg" className="w-full" loading={loading}>
        {needsCode ? "Verify & sign in" : "Sign in"}
        {!loading && <Icon name="ArrowRight" size={17} />}
      </Button>
    </form>
  );
}
