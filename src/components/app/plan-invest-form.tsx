"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { formatMoney } from "@/lib/utils";
import { isInsufficientFunds, redirectToDeposit } from "@/lib/purchase-error";

export function PlanInvestForm({
  planId,
  min,
  max,
  roiPct,
  durationDays,
  payoutCadence,
}: {
  planId: string;
  min: number;
  max: number;
  roiPct: string;
  durationDays: number;
  payoutCadence: string;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(min));
  const [error, setError] = useState<string | null>(null);
  const [needsKyc, setNeedsKyc] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const amountNumber = Number(amount);
  const amountValid = Number.isFinite(amountNumber) && amountNumber >= min && amountNumber <= max;
  const roi = Number.parseFloat(roiPct) || 0;
  const principalCents = amountValid ? Math.round(amountNumber * 100) : 0;
  const returnCents = Math.round(principalCents * (roi / 100));
  const payoutLabel = useMemo(
    () => payoutCadence.replace(/_/g, " "),
    [payoutCadence],
  );

  function submit() {
    setError(null);
    setNeedsKyc(false);
    setSuccess(null);
    if (!amountValid) {
      setError(`Enter an amount between ${formatMoney(Math.round(min * 100))} and ${formatMoney(Math.round(max * 100))}.`);
      return;
    }
    startTransition(async () => {
      try {
        const response = await fetch("/api/plans/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ planId, amount: amountNumber }),
        });
        const json = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (isInsufficientFunds(response.status, json)) {
            setError("No funds available — opening the deposit page.");
            redirectToDeposit(router);
            return;
          }
          if (json.code === "kyc_required") {
            setNeedsKyc(true);
            setError(json.error ?? "Identity verification is required before investing.");
          } else {
            setError(json.error ?? "Could not subscribe to this plan.");
          }
          return;
        }
        setSuccess(`Subscription placed for ${formatMoney(principalCents)}. Your portfolio has been updated.`);
        router.refresh();
      } catch {
        setError("Network error — please try again.");
      }
    });
  }

  return (
    <div className="space-y-3">
      {error && (
        <Alert tone="danger" live>
          <span>{error}</span>
          {needsKyc && (
            <Link
              href="/verify"
              className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-soft hover:underline"
            >
              Complete verification <Icon name="ArrowRight" size={13} />
            </Link>
          )}
        </Alert>
      )}
      {success && <Alert tone="success" live>{success}</Alert>}

      <Field
        id={`plan-amount-${planId}`}
        label="Investment amount (USD)"
        name="amount"
        type="number"
        min={min}
        max={max}
        step="0.01"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        error={amount.length > 0 && !amountValid ? `Use ${formatMoney(Math.round(min * 100))}–${formatMoney(Math.round(max * 100))}.` : undefined}
        hint={`${formatMoney(Math.round(min * 100))} minimum · ${formatMoney(Math.round(max * 100))} maximum`}
        icon={<Icon name="CircleDollarSign" size={16} />}
      />

      <dl className="grid gap-2 rounded-xl border border-line bg-ink-2/50 p-3 text-[0.74rem]">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Term</dt>
          <dd className="font-semibold text-fg">{durationDays} days</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Plan ROI</dt>
          <dd className="font-semibold text-gold">{roi.toFixed(2)}%</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">Estimated return</dt>
          <dd className="tabular font-semibold text-teal">{formatMoney(returnCents)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line/70 pt-2">
          <dt className="text-muted">Payout</dt>
          <dd className="font-semibold capitalize text-soft">{payoutLabel}</dd>
        </div>
      </dl>

      <Button type="button" className="w-full" onClick={submit} loading={pending} disabled={!amountValid || pending}>
        <Icon name="ArrowRight" size={15} /> Subscribe
      </Button>
    </div>
  );
}
