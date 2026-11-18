"use client";

import { useState } from "react";
import { ActionFeedback } from "@/components/admin/action-feedback";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select } from "@/components/ui/input";
import {
  DEPOSIT_METHOD_LABELS,
  DEPOSIT_METHODS,
  type DepositMethod,
} from "@/lib/deposit-methods";
import type { DepositWallet } from "@/lib/deposit-wallets";

/** Admin editor for the wallet shown on each client deposit method's payment page. */
export function DepositWalletForm({
  initialWallets,
  canManage,
}: {
  initialWallets: DepositWallet[];
  canManage: boolean;
}) {
  const action = useAdminAction();
  const [wallets, setWallets] = useState(initialWallets);

  function update(index: number, patch: Partial<DepositWallet>) {
    setWallets((current) =>
      current.map((wallet, i) => (i === index ? { ...wallet, ...patch } : wallet)),
    );
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    void action.run<{ wallets: DepositWallet[] }>(
      "/api/admin/deposits/wallets",
      { method: "PUT", body: JSON.stringify(wallets) },
      {
        success: "Deposit wallets saved. Clients now see the updated addresses and QR codes.",
        errorFallback: "Could not save deposit wallets.",
        reason: "Confirm your password before changing deposit wallet addresses.",
        onSuccess: (data) => {
          if (Array.isArray(data.wallets)) setWallets(data.wallets);
        },
      },
    );
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <ActionFeedback action={action} />

      <div className="space-y-3">
        {DEPOSIT_METHODS.map((method: DepositMethod, index) => {
          const wallet = wallets[index];
          if (!wallet) return null;
          return (
            <div
              key={method}
              className="rounded-xl border border-line bg-ink-2/40 p-3"
            >
              <div className="grid gap-3 md:grid-cols-[170px_100px_180px_1fr_auto] md:items-end">
                <Select
                  label="Payment method"
                  value={wallet.method}
                  disabled
                  aria-label={`Payment method ${index + 1}`}
                >
                  <option value={method}>{DEPOSIT_METHOD_LABELS[method]}</option>
                </Select>
                <Field
                  label="Coin"
                  value={wallet.coin}
                  maxLength={24}
                  disabled={!canManage || action.busy}
                  onChange={(event) => update(index, { coin: event.target.value })}
                  aria-label={`Coin for ${DEPOSIT_METHOD_LABELS[method]}`}
                />
                <Field
                  label="Network"
                  value={wallet.network}
                  maxLength={80}
                  disabled={!canManage || action.busy}
                  onChange={(event) => update(index, { network: event.target.value })}
                  aria-label={`Network for ${DEPOSIT_METHOD_LABELS[method]}`}
                />
                <Field
                  label="Wallet address"
                  value={wallet.address}
                  maxLength={256}
                  placeholder="Paste the address clients should see"
                  disabled={!canManage || action.busy}
                  onChange={(event) => update(index, { address: event.target.value })}
                  aria-label={`Wallet address for ${DEPOSIT_METHOD_LABELS[method]}`}
                />
                <Checkbox
                  label="Active"
                  checked={wallet.active}
                  disabled={!canManage || action.busy}
                  onChange={(event) => update(index, { active: event.target.checked })}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button type="submit" loading={action.busy} disabled={!canManage}>
          Save wallet configuration
        </Button>
        <p className="max-w-lg text-[0.68rem] leading-relaxed text-muted">
          Disabled or empty rows are hidden from clients. This is a demonstration
          environment — never publish an address that should receive real funds.
        </p>
      </div>

      {!canManage && (
        <p className="text-[0.72rem] text-gold">
          Your role has read-only access to platform settings.
        </p>
      )}
    </form>
  );
}
