"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { formatDateTime, formatMoney } from "@/lib/utils";
import type { WithdrawalRecord } from "@/lib/withdrawals";

const METHODS = [{ value: "crypto", label: "Crypto wallet" }] as const;

export function WithdrawClient({
  initialWithdrawals,
  balanceCents,
  withdrawalPaused = false,
  withdrawalCodeRequired = false,
  tradeRequirement = { required: 0, completed: 0 },
}: {
  initialWithdrawals: WithdrawalRecord[];
  balanceCents: number;
  withdrawalPaused?: boolean;
  withdrawalCodeRequired?: boolean;
  tradeRequirement?: { required: number; completed: number };
}) {
  const router = useRouter();
  const [withdrawals, setWithdrawals] = useState(initialWithdrawals);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ method: "crypto", amount: "100", destination: "", code: "" });
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [demoCode, setDemoCode] = useState<string | null>(null);

  const openCount = withdrawals.filter((w) => w.status === "awaiting_code" || w.status === "pending").length;
  const tradesRemaining = Math.max(0, tradeRequirement.required - tradeRequirement.completed);
  const blocked = withdrawalPaused || tradesRemaining > 0;

  async function createWithdrawal(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setDemoCode(null);
    startTransition(async () => {
      const response = await fetch("/api/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: form.method,
          amount: Number(form.amount),
          destination: form.destination,
          ...(withdrawalCodeRequired ? { code: form.code.trim() } : {}),
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json.error ?? "Could not create withdrawal request.");
        return;
      }
      setWithdrawals((prev) => [json.withdrawal, ...prev]);
      if (json.verificationCode) {
        setDemoCode(json.verificationCode);
        setNotice(`Verification code issued: ${json.verificationCode}. Enter it below to move the request to staff review.`);
      }
      setForm({ ...form, amount: "100", destination: "", code: "" });
      router.refresh();
    });
  }

  async function verifyCode(id: string) {
    setError(null);
    const code = codes[id] ?? "";
    startTransition(async () => {
      const response = await fetch(`/api/withdrawals/${id}/verify-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json.error ?? "Could not verify the code.");
        return;
      }
      setWithdrawals((prev) => prev.map((w) => (w.id === id ? json.withdrawal : w)));
      setCodes((prev) => ({ ...prev, [id]: "" }));
      setNotice("Verification code accepted. Your withdrawal is now pending staff review.");
      router.refresh();
    });
  }

  async function cancel(id: string) {
    setError(null);
    startTransition(async () => {
      const response = await fetch(`/api/withdrawals/${id}/cancel`, { method: "POST" });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json.error ?? "Could not cancel withdrawal.");
        return;
      }
      setWithdrawals((prev) => prev.map((w) => (w.id === id ? json.withdrawal : w)));
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">Wallet</Badge>
            <Badge tone="gold" dot>Code-gated</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Withdraw funds
          </h1>
          <p className="mt-1 max-w-2xl text-[0.85rem] text-muted">
            Request a payout from your available balance. Funds are held on request, verified with
            a code, then reviewed by finance before settlement.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Available balance" value={formatMoney(balanceCents)} icon={<Icon name="Wallet" size={17} />} tone="up" />
        <Stat label="Open requests" value={String(openCount)} icon={<Icon name="Clock" size={17} />} tone="gold" />
        <Stat label="Total requests" value={String(withdrawals.length)} icon={<Icon name="Receipt" size={17} />} />
      </div>

      {(error || notice || demoCode) && (
        <div className="space-y-2">
          {error && <div className="rounded-xl border border-rose/30 bg-rose/10 px-4 py-3 text-[0.8rem] text-rose">{error}</div>}
          {notice && <div className="rounded-xl border border-teal/30 bg-teal/10 px-4 py-3 text-[0.8rem] text-teal">{notice}</div>}
          {demoCode && (
            <div className="rounded-xl border border-brand/30 bg-brand/[0.08] px-4 py-3">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-brand-soft">Verification code</p>
              <p className="mt-1 tabular font-display text-[1.5rem] font-extrabold tracking-[0.2em] text-white">{demoCode}</p>
              <p className="mt-1 text-[0.72rem] text-muted">Use this code to move your request to staff review.</p>
            </div>
          )}
        </div>
      )}

      {withdrawalPaused && (
        <div className="rounded-xl border border-gold/30 bg-gold/[0.07] px-4 py-3 text-[0.8rem] leading-relaxed text-gold/90">
          Withdrawals are paused by a demo control. No payment is requested in this portal; contact
          support in the demo if you need the flag changed.
        </div>
      )}
      {tradesRemaining > 0 && (
        <div className="rounded-xl border border-brand/25 bg-brand/[0.06] px-4 py-3 text-[0.8rem] leading-relaxed text-soft">
          Demo withdrawal requirement: {tradeRequirement.completed} of {tradeRequirement.required}{" "}
          trades completed. Complete {tradesRemaining} more demo trade{tradesRemaining === 1 ? "" : "s"}{" "}
          before requesting a withdrawal.
        </div>
      )}
      {withdrawalCodeRequired && !withdrawalPaused && (
        <div className="rounded-xl border border-brand/25 bg-brand/[0.06] px-4 py-3 text-[0.8rem] leading-relaxed text-soft">
          An administrator must issue a 6-digit demo withdrawal code before a request can be
          submitted. No real payment is involved.
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <Card>
          <CardHeader title="New withdrawal" subtitle="Funds are held immediately" icon={<Icon name="ArrowUpFromLine" size={16} />} />
          <CardBody>
            <form onSubmit={createWithdrawal} className="space-y-4">
              <Select label="Payout method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Select>
              <Field label="Amount (USD)" type="number" min={50} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} hint="Minimum $50.00 · debited from available cash and held for review." required />
              <Field label="Destination" value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} placeholder={form.method === "crypto" ? "Wallet address or network details" : "Bank account / IBAN details"} required />
              {withdrawalCodeRequired && (
                <Field
                  label="Admin demo code"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                  placeholder="6-digit code"
                  inputMode="numeric"
                  maxLength={6}
                  hint="Issued by an administrator for this demo account."
                  required
                />
              )}
              <Button
                type="submit"
                className="w-full"
                loading={pending}
                disabled={pending || blocked || (withdrawalCodeRequired && form.code.trim().length !== 6)}
              >
                <Icon name="Lock" size={15} /> Request withdrawal
              </Button>
              <ul className="space-y-1 text-[0.68rem] leading-relaxed text-muted">
                <li>• A 6-digit verification code is required before finance review.</li>
                <li>• Cancelling before verification refunds the held amount to cash.</li>
                <li>• Approved payouts are reviewed and settled by finance.</li>
              </ul>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Withdrawal requests" subtitle="Verification, review and settlement" />
          <CardBody className="space-y-3">
            {withdrawals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line p-8 text-center">
                <Icon name="ArrowUpFromLine" size={22} className="mx-auto text-muted" />
                <p className="mt-2 text-[0.84rem] font-semibold text-white">No withdrawals yet</p>
                <p className="mt-1 text-[0.74rem] text-muted">Submit a request when you are ready to withdraw.</p>
              </div>
            ) : (
              withdrawals.map((w) => (
                <div key={w.id} className="rounded-xl border border-line bg-ink-2/40 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[0.84rem] font-semibold text-white">{formatMoney(w.amountCents)}</p>
                        <StatusBadge status={w.status} />
                      </div>
                      <p className="mt-0.5 text-[0.7rem] text-muted">
                        {w.reference} · {w.method.replace(/_/g, " ")} · {formatDateTime(w.createdAt)}
                      </p>
                      <p className="mt-1 text-[0.7rem] text-soft">Destination: <span className="text-muted">{w.destination}</span></p>
                      {w.decisionReason && <p className="mt-1 text-[0.72rem] text-soft"><span className="font-medium text-white">Review note:</span> {w.decisionReason}</p>}
                    </div>
                    {w.status === "awaiting_code" && (
                      <Button size="sm" variant="ghost" onClick={() => void cancel(w.id)} disabled={pending}>
                        Cancel
                      </Button>
                    )}
                  </div>
                  {w.status === "awaiting_code" && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-line/70 pt-3 sm:flex-row sm:items-end">
                      <div className="flex-1">
                        <Field
                          label="Verification code"
                          value={codes[w.id] ?? ""}
                          onChange={(e) => setCodes({ ...codes, [w.id]: e.target.value })}
                          placeholder="6-digit code"
                          maxLength={6}
                        />
                      </div>
                      <Button type="button" onClick={() => void verifyCode(w.id)} disabled={pending || (codes[w.id] ?? "").length !== 6}>
                        <Icon name="ShieldCheck" size={15} /> Verify
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
