"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { STAFF_ROLES, ROLE_LABELS } from "@/lib/rbac";

const ROLES = STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

export function CreateStaffForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "super_admin",
    password: "",
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Unable to create staff account");
        setLoading(false);
        return;
      }
      setMessage(`Staff account created for ${data.staff?.email ?? form.email}.`);
      setForm({ name: "", email: "", role: "super_admin", password: "" });
      router.refresh();
    } catch {
      setError("Network error — please try again");
    }
    setLoading(false);
  }

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  const inputCls =
    "h-10 w-full rounded-xl border border-line bg-ink-2/80 px-3 text-[0.82rem] text-white placeholder:text-muted/70 focus:border-brand/60 focus:outline-none";

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && (
        <div className="rounded-lg border border-rose/30 bg-rose/10 px-3 py-2 text-[0.74rem] text-rose">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-teal/30 bg-teal/10 px-3 py-2 text-[0.74rem] text-teal">
          {message}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="text-[0.7rem] font-medium text-soft">Full name</span>
          <input
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="Jane Admin"
            className={inputCls}
            required
          />
        </label>
        <label className="space-y-1">
          <span className="text-[0.7rem] font-medium text-soft">Email</span>
          <input
            type="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder="admin2@fidelismarkets.demo"
            className={inputCls}
            required
          />
        </label>
        <label className="space-y-1">
          <span className="text-[0.7rem] font-medium text-soft">Role</span>
          <select
            value={form.role}
            onChange={(e) => set("role", e.target.value)}
            className={inputCls}
          >
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[0.7rem] font-medium text-soft">Temporary password</span>
          <input
            type="password"
            value={form.password}
            onChange={(e) => set("password", e.target.value)}
            placeholder="Min 8 chars, upper/lower/number"
            className={inputCls}
            required
          />
        </label>
      </div>
      <p className="text-[0.68rem] text-muted">
        Password must be at least 8 characters and include uppercase, lowercase, and a number.
        New staff sign in at <span className="text-soft">/admin/login</span>.
      </p>
      <Button type="submit" loading={loading}>
        <Icon name="UserPlus" size={15} /> Create staff account
      </Button>
    </form>
  );
}
