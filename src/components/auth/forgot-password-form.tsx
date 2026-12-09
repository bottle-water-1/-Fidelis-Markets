"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";

const STORAGE_KEY = "fm_pending_password_reset";

export function ForgotPasswordForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "We could not start password recovery");
        return;
      }
      // Remember the email locally for context; the code is never returned or stored.
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ email: email.trim(), issuedAt: Date.now() }),
      );
      setNotice("If an account exists for that email, a 6-digit reset code has been sent. Enter it on the next page to set a new password.");
      router.push("/reset-password");
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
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
          <Icon name="CheckCircle2" size={16} className="mt-0.5 shrink-0" />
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
        required
      />

      <Button type="submit" size="lg" className="w-full" loading={loading}>
        Send reset code <Icon name="ArrowRight" size={17} />
      </Button>

      <p className="text-center text-[0.72rem] text-muted">
        Already have a code?{" "}
        <Link href="/reset-password" className="text-brand-soft hover:underline">
          Enter it here
        </Link>
        .
      </p>
    </form>
  );
}
