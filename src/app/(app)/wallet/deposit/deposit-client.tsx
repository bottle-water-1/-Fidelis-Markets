"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { formatDateTime, formatMoney } from "@/lib/utils";
import type { DepositRecord } from "@/lib/deposits";

const METHODS = [
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "usdt_trc20", label: "USDT (TRC20)" },
  { value: "usdt_erc20", label: "USDT (ERC20)" },
  { value: "bitcoin", label: "Bitcoin (BTC)" },
  { value: "ethereum", label: "Ethereum (ETH)" },
] as const;

export function DepositClient({ initialDeposits }: { initialDeposits: DepositRecord[] }) {
  const router = useRouter();
  const [deposits, setDeposits] = useState(initialDeposits);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ method: "bank_transfer", amount: "500", note: "" });
  const [uploading, setUploading] = useState<string | null>(null);

  const pendingCount = deposits.filter((d) => d.status === "pending").length;
  const approved = deposits.filter((d) => d.status === "approved").reduce((sum, d) => sum + d.amountCents, 0);

  async function createDeposit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const response = await fetch("/api/deposits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, amount: Number(form.amount) }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json.error ?? "Could not create deposit request.");
        return;
      }
      setDeposits((prev) => [json.deposit, ...prev]);
      router.refresh();
    });
  }

  async function uploadProof(id: string, file: File) {
    setError(null);
    setUploading(id);
    const body = new FormData();
    body.set("proof", file);
    try {
      const response = await fetch(`/api/deposits/${id}/proof`, { method: "POST", body });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json.error ?? "Could not upload proof.");
        return;
      }
      setDeposits((prev) => prev.map((d) => (d.id === id ? json.deposit : d)));
      router.refresh();
    } finally {
      setUploading(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">Wallet</Badge>
            <Badge tone="gold" dot>Demo funding</Badge>
          </div>
          <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
            Deposit funds
          </h1>
          <p className="mt-1 max-w-2xl text-[0.85rem] text-muted">
            Create a deposit request and upload proof of payment. Finance reviews and credits your
            simulated balance once approved. No real funds are collected in this environment.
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
          <CardHeader title="New deposit" subtitle="Step 1: create a request" icon={<Icon name="ArrowDownToLine" size={16} />} />
          <CardBody>
            <form onSubmit={createDeposit} className="space-y-4">
              {error && <div className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-[0.78rem] text-rose">{error}</div>}
              <Select label="Payment method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Select>
              <Field
                label="Amount (USD)"
                type="number"
                min={10}
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                hint="Minimum $10.00 · maximum $250,000.00 per request."
                required
              />
              <div className="flex flex-wrap gap-2">
                {[100, 500, 1000, 5000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setForm({ ...form, amount: String(amt) })}
                    className="rounded-lg border border-line bg-ink-2/70 px-3 py-1.5 text-[0.74rem] font-medium text-soft hover:border-line-2 hover:text-white"
                  >
                    ${amt.toLocaleString()}
                  </button>
                ))}
              </div>
              <Field label="Note (optional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Reference or instructions" />
              <Button type="submit" className="w-full" loading={pending} disabled={pending}>
                <Icon name="Receipt" size={15} /> Create deposit request
              </Button>
              <p className="text-[0.68rem] leading-relaxed text-muted">
                After creating the request, upload proof of payment below. Your balance updates only after staff approval.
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
                <p className="mt-1 text-[0.74rem] text-muted">Create a request to fund your demo balance.</p>
              </div>
            ) : (
              deposits.map((d) => (
                <div key={d.id} className="rounded-xl border border-line bg-ink-2/40 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[0.84rem] font-semibold text-white">{formatMoney(d.amountCents)}</p>
                        <StatusBadge status={d.status} />
                      </div>
                      <p className="mt-0.5 text-[0.7rem] text-muted">
                        {d.reference} · {d.method.replace(/_/g, " ")} · {formatDateTime(d.createdAt)}
                      </p>
                      {d.decisionReason && (
                        <p className="mt-2 text-[0.74rem] text-soft">
                          <span className="font-medium text-white">Review note:</span> {d.decisionReason}
                        </p>
                      )}
                      {d.proofFileName && (
                        <p className="mt-1 inline-flex items-center gap-1.5 text-[0.7rem] text-teal">
                          <Icon name="CheckCircle2" size={12} /> Proof uploaded: {d.proofFileName}
                        </p>
                      )}
                    </div>
                    {d.status === "pending" && (
                      <label className="inline-flex cursor-pointer items-center gap-2 self-start rounded-lg border border-line bg-ink/60 px-3 py-2 text-[0.74rem] font-medium text-soft hover:border-line-2 hover:text-white">
                        <Icon name={uploading === d.id ? "Loader2" : "FileText"} size={14} className={uploading === d.id ? "animate-spin" : ""} />
                        {d.proofKey ? "Replace proof" : "Upload proof"}
                        <input
                          type="file"
                          accept=".pdf,image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void uploadProof(d.id, file);
                            e.currentTarget.value = "";
                          }}
                          disabled={uploading === d.id}
                        />
                      </label>
                    )}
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
