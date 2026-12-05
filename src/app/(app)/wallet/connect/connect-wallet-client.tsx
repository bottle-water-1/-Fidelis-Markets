"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/input";

type WalletOption = { id: string; name: string };

export function ConnectWalletClient({ wallets }: { wallets: WalletOption[] }) {
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "metamask");
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function connect() {
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/wallet/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletId }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        error?: string;
        address?: string;
        chainId?: number;
      };
      if (!response.ok || !json.address) {
        setError(json.error ?? "Could not connect the wallet.");
        return;
      }
      setAddress(json.address);
      setChainId(json.chainId ?? null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Wallet</Badge>
          <Badge tone="neutral">No signature requested</Badge>
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-fg sm:text-[2.05rem]">
          Connect wallet
        </h1>
        <p className="mt-1 max-w-2xl text-[0.85rem] text-muted">
          Select a supported wallet to view its linked address. No assets are moved and
          no signature is requested.
        </p>
      </div>

      <Card>
        <CardHeader
          title="Wallet connection"
          subtitle="Choose a wallet provider"
          icon={<Icon name="Wallet" size={16} />}
        />
        <CardBody className="space-y-4">
          <Select
            label="Wallet provider"
            value={walletId}
            onChange={(event) => setWalletId(event.target.value)}
          >
            {wallets.map((wallet) => (
              <option key={wallet.id} value={wallet.id}>
                {wallet.name}
              </option>
            ))}
          </Select>

          {error && (
            <p role="alert" className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-[0.78rem] text-rose">
              {error}
            </p>
          )}

          <Button type="button" onClick={() => void connect()} loading={loading} disabled={!walletId}>
            <Icon name="Wallet" size={15} /> Connect wallet
          </Button>

          {address && (
            <div className="space-y-2 rounded-xl border border-line bg-ink-2/50 p-4">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted">
                Connected address
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="min-w-0 flex-1 break-all text-[0.78rem] text-brand-soft">{address}</code>
                <CopyButton value={address} variant="button" label="Copy address" />
              </div>
              {chainId !== null && (
                <p className="text-[0.72rem] text-muted">Chain ID: {chainId}</p>
              )}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
