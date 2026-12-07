"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Checkbox } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { passwordIssues } from "@/lib/auth/password";
import { cn } from "@/lib/utils";

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const refCode = (searchParams.get("ref") || "").trim().slice(0, 40);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    country: "",
  });
  const [accept, setAccept] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const issues = useMemo(() => passwordIssues(form.password), [form.password]);
  const strength = Math.max(0, 4 - issues.length);

  function update(key: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!accept) {
      setError("Please accept the terms to continue");
      return;
    }
    if (!form.country.trim()) {
      setError("Country is required");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, acceptTerms: true, ...(refCode ? { ref: refCode } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Unable to create your account");
        setLoading(false);
        return;
      }
      // The account is active as soon as it is created, so send the client
      // straight to sign in with the email prefilled.
      router.replace(`/login?registered=1&email=${encodeURIComponent(form.email.trim())}`);
    } catch {
      setError("Network error — please try again");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {refCode && (
        <div className="flex items-start gap-2 rounded-xl border border-brand/25 bg-brand/10 px-3.5 py-3 text-[0.8rem] text-soft">
          <Icon name="Gift" size={16} className="mt-0.5 shrink-0 text-brand-soft" />
          <span>Referral code applied: <span className="font-semibold text-fg">{refCode}</span></span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 px-3.5 py-3 text-[0.8rem] text-rose">
          <Icon name="AlertCircle" size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="First name"
          name="firstName"
          placeholder="Godswill"
          autoComplete="given-name"
          value={form.firstName}
          onChange={update("firstName")}
          required
        />
        <Field
          label="Last name"
          name="lastName"
          placeholder="Patrick"
          autoComplete="family-name"
          value={form.lastName}
          onChange={update("lastName")}
          required
        />
      </div>

      <Field
        label="Email address"
        name="email"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        icon={<Icon name="Mail" size={16} />}
        value={form.email}
        onChange={update("email")}
        required
      />

      <div>
        <Field
          label="Password"
          name="password"
          type={show ? "text" : "password"}
          placeholder="Create a strong password"
          autoComplete="new-password"
          icon={<Icon name="Lock" size={16} />}
          value={form.password}
          onChange={update("password")}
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
        {form.password.length > 0 && (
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
        label="Country"
        name="country"
        placeholder="USA"
        autoComplete="country-name"
        icon={<Icon name="Globe" size={16} />}
        value={form.country}
        onChange={update("country")}
        maxLength={80}
        required
      />

      <Checkbox
        checked={accept}
        onChange={(e) => setAccept(e.target.checked)}
        label={
          <>
            I agree to the{" "}
            <Link href="/legal/terms" className="text-brand-soft hover:underline">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/legal/privacy" className="text-brand-soft hover:underline">
              Privacy Policy
            </Link>
            .
          </>
        }
      />

      <Button type="submit" size="lg" className="w-full" loading={loading}>
        Create account
        {!loading && <Icon name="ArrowRight" size={17} />}
      </Button>
    </form>
  );
}
