"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { formatDateTime, formatMoney } from "@/lib/utils";
import {
  DEPOSIT_METHODS,
  DEPOSIT_METHOD_LABELS,
  depositMethodLabel,
  isDepositMethod,
} from "@/lib/deposit-methods";
import type { DepositRecord } from "@/lib/deposits";

const MIN_AMOUNT = 10;
const MAX_AMOUNT = 250_000;

function amountIsValid(value: string) {
  const amount = Number(value);
  return (
    value.trim() !== "" &&
    Number.isFinite(amount) &&
    amount >= MIN_AMOUNT &&
    amount <= MAX_AMOUNT
  );
}

export function DepositClient({ initialDeposits }: { initialDeposits: DepositRecord[] }) {
  const router = useRouter();
  const [deposits, setDeposits] = useState(initialDeposits);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ method: "", amount: "", note: "" });

  const pendingCount = deposits.filter((d) => d.status === "pending").length;
  const approved = deposits
    .filter((d) => d.status === "approved")
    .reduce((sum, d) => sum + d.amountCents, 0);
  const canProceed = isDepositMethod(form.method) && amountIsValid(form.amount);

  function createDeposit(event: React.FormEvent) {
    event.preventDefault();
    if (!canProceed) return;
    setError(null);

    startTransition(async () => {
      try {
        const response = await fetch("/api/deposits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            method: form.method,
            amount: Number(form.amount),
            note: form.note,
          }),
        });
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json.deposit?.id) {
          setError(json.error ?? "Could not create deposit request.");
          return;
        }

        setDeposits((current) => [json.deposit as DepositRecord, ...current]);
        router.refresh();
        router.push(`/wallet/deposit/${json.deposit.id}/pay`);
      } catch {
        setError("Network error — please try again.");
      }
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">Wallet</Badge>
            <Badge tone="gold" dot>Funding</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Deposit funds
          </h1>
          <p className="mt-1 max-w-2xl text-[0.85rem] text-muted">
            Choose a payment method and amount, then continue to the payment page for
            the wallet address, QR code and proof upload.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Pending review" value={String(pendingCount)} icon={<Icon name="Clock" size={17} />} tone="gold" />
        <Stat label="Approved total" value={formatMoney(approved)} icon={<Icon name="ArrowDownToLine" size={17} />} tone="up" />
        <Stat label="Requests" value={String(deposits.length)} icon={<Icon name="Receipt" size={17} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <Card>
          <CardHeader
            title="New deposit"
            subtitle="Step 1 of 2 — choose method and amount"
            icon={<Icon name="ArrowDownToLine" size={16} />}
          />
          <CardBody>
            <form onSubmit={createDeposit} className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-line bg-ink-2/40 px-3 py-2 text-[0.7rem] text-muted">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-brand/20 text-[0.65rem] font-bold text-brand-soft">1</span>
                <span className="font-medium text-soft">Payment details</span>
                <Icon name="ArrowRight" size={12} />
                <span className="grid h-5 w-5 place-items-center rounded-full border border-line-2 text-[0.65rem]">2</span>
                <span>Pay &amp; upload proof</span>
              </div>

              {error && (
                <div className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-[0.78rem] text-rose">
                  {error}
                </div>
              )}

              <Select
                label="Payment method"
                value={form.method}
                onChange={(event) => setForm({ ...form, method: event.target.value })}
                hint="A separate wallet and QR code is shown for each method."
                required
              >
                <option value="" disabled>Select a payment method</option>
                {DEPOSIT_METHODS.map((method) => (
                  <option key={method} value={method}>{DEPOSIT_METHOD_LABELS[method]}</option>
                ))}
              </Select>

              <Field
                label="Amount (USD)"
                type="number"
                min={MIN_AMOUNT}
                max={MAX_AMOUNT}
                step="0.01"
                value={form.amount}
                onChange={(event) => setForm({ ...form, amount: event.target.value })}
                hint={`Minimum $${MIN_AMOUNT.toFixed(2)} · maximum $${MAX_AMOUNT.toLocaleString("en-US", { minimumFractionDigits: 2 })} per request.`}
                required
              />

              <div className="flex flex-wrap gap-2">
                {[100, 500, 1000, 5000].map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => setForm({ ...form, amount: String(amount) })}
                    className="rounded-lg border border-line bg-ink-2/70 px-3 py-1.5 text-[0.74rem] font-medium text-soft hover:border-line-2 hover:text-white"
                  >
                    ${amount.toLocaleString()}
                  </button>
                ))}
              </div>

              <Field
                label="Note (optional)"
                value={form.note}
                onChange={(event) => setForm({ ...form, note: event.target.value })}
                placeholder="Reference or instructions"
                maxLength={280}
              />

              <Button
                type="submit"
                className="w-full"
                loading={pending}
                disabled={!canProceed || pending}
              >
                <Icon name={canProceed ? "ArrowRight" : "Receipt"} size={15} />
                {canProceed ? "Proceed with Deposit" : "Send request"}
              </Button>

              <p className="text-[0.68rem] leading-relaxed text-muted">
                {canProceed
                  ? "You will be taken to the payment page to see the wallet address and upload your proof."
                  : "Select a payment method and enter an amount to continue."}
              </p>
              <p className="text-[0.66rem] leading-relaxed text-muted/80">
                Demonstration platform — no real funds are held. Balances change only
                after a demo request is approved.
              </p>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Your deposits" subtitle="Requests and proof-of-payment status" />
          <CardBody className="space-y-3">
            {deposits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line p-8 text-center">
                <Icon name="ArrowDownToLine" size={22} className="mx-auto text-muted" />
                <p className="mt-2 text-[0.84rem] font-semibold text-white">No deposits yet</p>
                <p className="mt-1 text-[0.74rem] text-muted">Create a request to continue to payment instructions.</p>
              </div>
            ) : (
              deposits.map((deposit) => (
                <div key={deposit.id} className="rounded-xl border border-line bg-ink-2/40 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[0.84rem] font-semibold text-white">
                          {formatMoney(deposit.amountCents)}
                        </p>
                        <StatusBadge status={deposit.status} />
                      </div>
                      <p className="mt-0.5 text-[0.7rem] text-muted">
                        {deposit.reference} · {depositMethodLabel(deposit.method)} ·{" "}
                        {formatDateTime(deposit.createdAt)}
                      </p>
                      {deposit.decisionReason && (
                        <p className="mt-2 text-[0.74rem] text-soft">
                          <span className="font-medium text-white">Review note:</span>{" "}
                          {deposit.decisionReason}
                        </p>
                      )}
                      {deposit.proofFileName && (
                        <p className="mt-1 inline-flex items-center gap-1.5 text-[0.7rem] text-teal">
                          <Icon name="CheckCircle2" size={12} /> Proof uploaded:{" "}
                          {deposit.proofFileName}
                        </p>
                      )}
                    </div>
                    <Link
                      href={`/wallet/deposit/${deposit.id}/pay`}
                      className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-brand/30 bg-brand/10 px-3 py-2 text-[0.74rem] font-semibold text-brand-soft hover:bg-brand/15"
                    >
                      {deposit.status === "pending" && !deposit.proofKey
                        ? "Continue payment"
                        : "View payment"}
                      <Icon name="ArrowRight" size={12} />
                    </Link>
                  </div>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
