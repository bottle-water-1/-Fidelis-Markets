"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [totpRequired, setTotpRequired] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Unable to sign in");
        if (data.totpRequired) setTotpRequired(true);
        setLoading(false);
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error — please try again");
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

      <Field
        label="Staff email"
        name="email"
        type="email"
        autoComplete="username"
        placeholder="you@fidelismarkets.demo"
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
            className="text-muted transition-colors hover:text-white"
            aria-label={show ? "Hide password" : "Show password"}
          >
            <Icon name={show ? "EyeOff" : "Eye"} size={16} />
          </button>
        }
      />

      <AnimatePresence initial={false}>
        {totpRequired && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <Field
              label="Authenticator code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              icon={<Icon name="Smartphone" size={16} />}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="tabular tracking-[0.4em]"
              hint="6-digit code from your authenticator app"
              autoFocus
            />
          </motion.div>
        )}
      </AnimatePresence>

      <Button type="submit" size="lg" className="w-full" loading={loading}>
        Sign in to back office
        {!loading && <Icon name="ArrowRight" size={17} />}
      </Button>

      <p className="flex items-center justify-center gap-1.5 text-[0.7rem] text-muted">
        <Icon name="Lock" size={12} />
        Sessions expire after 12 hours. All sign-ins are audited.
      </p>
    </form>
  );
}
