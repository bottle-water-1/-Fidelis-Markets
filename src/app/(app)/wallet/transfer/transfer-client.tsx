"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Stat } from "@/components/ui/card";
import { Field } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { formatDateTime, formatMoney } from "@/lib/utils";
import type { TransferRecord } from "@/lib/transfers";

export function TransferClient({
  userId,
  initialTransfers,
  balanceCents,
}: {
  userId: string;
  initialTransfers: TransferRecord[];
  balanceCents: number;
}) {
  const router = useRouter();
  const [transfers, setTransfers] = useState(initialTransfers);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState({ recipient: "", amount: "50", note: "" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const response = await fetch("/api/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, amount: Number(form.amount) }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json.error ?? "Could not complete the transfer.");
        return;
      }
      setTransfers((prev) => [json.transfer, ...prev]);
      setSuccess(`Transfer ${json.transfer.reference} completed.`);
      setForm({ recipient: "", amount: "50", note: "" });
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">Wallet</Badge>
          <Badge tone="teal" dot>Instant · demo</Badge>
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
          Internal transfer
        </h1>
        <p className="mt-1 max-w-2xl text-[0.85rem] text-muted">
          Send simulated funds to another Fidelis Markets account by email or username. Transfers
          settle immediately through the ledger with no fee in this demo.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Available balance" value={formatMoney(balanceCents)} icon={<Icon name="Wallet" size={17} />} tone="up" />
        <Stat label="Transfers" value={String(transfers.length)} icon={<Icon name="Send" size={17} />} />
        <Stat label="Fee" value="$0.00" sub="Demo internal transfers" icon={<Icon name="Receipt" size={17} />} tone="gold" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <Card>
          <CardHeader title="Send funds" subtitle="Recipient email or username" icon={<Icon name="Send" size={16} />} />
          <CardBody>
            <form onSubmit={submit} className="space-y-4">
              {error && <div className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-[0.78rem] text-rose">{error}</div>}
              {success && <div className="rounded-xl border border-teal/30 bg-teal/10 px-3 py-2 text-[0.78rem] text-teal">{success}</div>}
              <Field label="Recipient" value={form.recipient} onChange={(e) => setForm({ ...form, recipient: e.target.value })} placeholder="email or username" required />
              <Field label="Amount (USD)" type="number" min={50} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} hint="Minimum $50.00." required />
              <Field label="Note (optional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="What's this for?" />
              <Button type="submit" className="w-full" loading={pending} disabled={pending}>
                <Icon name="Send" size={15} /> Send transfer
              </Button>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Transfer history" subtitle="Incoming and outgoing" />
          <CardBody className="space-y-2">
            {transfers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line p-8 text-center">
                <Icon name="Send" size={22} className="mx-auto text-muted" />
                <p className="mt-2 text-[0.84rem] font-semibold text-white">No transfers yet</p>
              </div>
            ) : (
              transfers.map((t) => {
                const outgoing = t.fromUserId === userId;
                return (
                  <div key={t.id} className="flex items-center gap-3 rounded-xl border border-line bg-ink-2/40 p-3">
                    <span className={outgoing ? "grid h-9 w-9 place-items-center rounded-xl bg-rose/10 text-rose ring-1 ring-rose/20" : "grid h-9 w-9 place-items-center rounded-xl bg-teal/10 text-teal ring-1 ring-teal/20"}>
                      <Icon name={outgoing ? "ArrowUpFromLine" : "ArrowDownToLine"} size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.8rem] font-semibold text-white">{outgoing ? "Sent" : "Received"} · {t.reference}</p>
                      <p className="truncate text-[0.68rem] text-muted">{formatDateTime(t.createdAt)}{t.note ? ` · ${t.note}` : ""}</p>
                    </div>
                    <p className={outgoing ? "tabular text-[0.82rem] font-bold text-rose" : "tabular text-[0.82rem] font-bold text-teal"}>
                      {outgoing ? "−" : "+"}{formatMoney(t.amountCents)}
                    </p>
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
