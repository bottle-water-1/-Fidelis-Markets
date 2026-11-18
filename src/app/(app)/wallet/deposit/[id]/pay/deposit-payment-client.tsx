"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import {
  DEPOSIT_METHOD_META,
  depositMethodLabel,
} from "@/lib/deposit-methods";
import type { DepositWallet } from "@/lib/deposit-wallets";
import type { DepositRecord } from "@/lib/deposits";
import { formatDateTime, formatMoney } from "@/lib/utils";

const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
];

const STEPS = ["Payment details", "Send payment", "Upload proof"];

export function DepositPaymentClient({
  deposit: initialDeposit,
  wallet,
  qrDataUrl,
}: {
  deposit: DepositRecord;
  wallet: DepositWallet | null;
  qrDataUrl: string | null;
}) {
  const router = useRouter();
  const [deposit, setDeposit] = useState(initialDeposit);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const meta = DEPOSIT_METHOD_META[deposit.method];
  const canUpload = deposit.status === "pending";

  function chooseFile(candidate: File | undefined) {
    setError(null);
    if (!candidate) return;
    if (!ACCEPTED_TYPES.includes(candidate.type)) {
      setError("Upload a PNG, JPG, WEBP, GIF or PDF file.");
      return;
    }
    if (candidate.size > MAX_PROOF_BYTES) {
      setError("File must be 10 MB or smaller.");
      return;
    }
    setFile(candidate);
  }

  async function copyAddress() {
    if (!wallet) return;
    try {
      await navigator.clipboard.writeText(wallet.address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      setError("Copy failed. Select the address and copy it manually.");
    }
  }

  async function submitProof(event: React.FormEvent) {
    event.preventDefault();
    if (!file || uploading) return;
    setError(null);
    setNotice(null);
    setUploading(true);

    const body = new FormData();
    body.set("proof", file);

    try {
      const response = await fetch(`/api/deposits/${deposit.id}/proof`, {
        method: "POST",
        body,
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.deposit) {
        setError(json.error ?? "Could not upload proof.");
        return;
      }
      setDeposit(json.deposit as DepositRecord);
      setFile(null);
      setNotice("Proof saved for staff review. Your balance is not credited until approval.");
      router.refresh();
    } catch {
      setError("Network error — please try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/wallet/deposit"
          className="inline-flex items-center gap-1.5 text-[0.76rem] font-medium text-muted hover:text-white"
        >
          <Icon name="ArrowLeft" size={13} /> Back to deposits
        </Link>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge tone="brand">Wallet</Badge>
          <Badge tone="gold" dot>Step 2 of 2</Badge>
          <StatusBadge status={deposit.status} />
        </div>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-tight text-white sm:text-[2.05rem]">
          Complete your deposit
        </h1>
        <p className="mt-1 max-w-2xl text-[0.85rem] text-muted">
          Use the wallet details below for this request, then upload your proof of
          payment. All balances and payment requests on this site are simulated.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-panel/70 p-3 text-[0.72rem]">
        {STEPS.map((step, index) => (
          <div key={step} className="flex items-center gap-2">
            <span
              className={`grid h-6 w-6 place-items-center rounded-full text-[0.68rem] font-bold ${
                index === 2
                  ? "bg-brand/20 text-brand-soft ring-1 ring-brand/40"
                  : "bg-teal/15 text-teal"
              }`}
            >
              {index === 2 ? "3" : <Icon name="Check" size={12} />}
            </span>
            <span className={index === 2 ? "font-semibold text-white" : "text-muted"}>{step}</span>
            {index < STEPS.length - 1 && <Icon name="ArrowRight" size={12} className="mx-1 text-muted/60" />}
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader
            title="Payment details"
            subtitle={deposit.reference}
            icon={<Icon name="Wallet" size={16} />}
          />
          <CardBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-ink-2/40 p-3">
                <p className="text-[0.64rem] uppercase tracking-[0.12em] text-muted">Amount to deposit</p>
                <p className="mt-1 font-display text-[1.35rem] font-extrabold tabular text-white">
                  {formatMoney(deposit.amountCents)}
                </p>
                <p className="mt-0.5 text-[0.68rem] text-muted">Demo USD value</p>
              </div>
              <div className="rounded-xl border border-line bg-ink-2/40 p-3">
                <p className="text-[0.64rem] uppercase tracking-[0.12em] text-muted">Selected coin</p>
                <p className="mt-1 font-display text-[1.35rem] font-extrabold text-white">{meta.coin}</p>
                <p className="mt-0.5 text-[0.68rem] text-muted">{depositMethodLabel(deposit.method)}</p>
              </div>
            </div>

            {wallet ? (
              <>
                <div>
                  <p className="mb-1.5 text-[0.78rem] font-medium text-soft">Wallet address</p>
                  <div className="flex flex-col gap-2 rounded-xl border border-line bg-ink-2/80 p-3 sm:flex-row sm:items-center">
                    <code className="min-w-0 flex-1 break-all text-[0.76rem] leading-relaxed text-brand-soft">
                      {wallet.address}
                    </code>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void copyAddress()}
                      className="shrink-0"
                    >
                      <Icon name={copied ? "Check" : "Copy"} size={13} />
                      {copied ? "Copied" : "Copy"}
                    </Button>
                  </div>
                  <p className="mt-1.5 text-[0.7rem] text-muted">Network: {wallet.network}</p>
                </div>

                <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-white p-4 text-center">
                  {qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrDataUrl}
                      alt={`QR code for the ${depositMethodLabel(deposit.method)} wallet address`}
                      className="h-[190px] w-[190px]"
                    />
                  ) : (
                    <Icon name="Wallet" size={40} className="text-[#050a13]" />
                  )}
                  <p className="text-[0.7rem] font-medium text-[#050a13]">
                    Scan with your wallet app to copy the address
                  </p>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-gold/25 bg-gold/[0.05] p-4 text-[0.78rem] text-gold/90">
                <div className="flex items-start gap-2">
                  <Icon name="AlertCircle" size={16} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold">No wallet configured for this method yet</p>
                    <p className="mt-1 text-gold/75">
                      Ask an administrator to add the address in Admin → Settings →
                      Deposit wallets. No QR code is shown until an address is available.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <p className="text-[0.68rem] leading-relaxed text-muted">
              Send the exact demo amount shown above and keep a screenshot or receipt
              of the transfer. The QR code contains the wallet address only.
            </p>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="How to complete this request"
              subtitle="Three steps, no real funds"
              icon={<Icon name="Info" size={16} />}
            />
            <CardBody className="space-y-3">
              {[
                ["1", "Send payment", "Use the address or QR code above for this request."],
                ["2", "Upload proof", "Attach the payment screenshot or receipt here."],
                ["3", "Wait for review", "A demo approval is required before any balance changes."],
              ].map(([number, title, body]) => (
                <div key={number} className="flex gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand/10 text-[0.72rem] font-bold text-brand-soft ring-1 ring-brand/20">
                    {number}
                  </span>
                  <div>
                    <p className="text-[0.8rem] font-semibold text-white">{title}</p>
                    <p className="mt-0.5 text-[0.72rem] leading-relaxed text-muted">{body}</p>
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={deposit.proofKey ? "Proof uploaded" : "Upload payment proof"}
              subtitle={deposit.proofUploadedAt ? formatDateTime(deposit.proofUploadedAt) : "PNG, JPG, WEBP, GIF or PDF up to 10 MB"}
              icon={<Icon name="FileText" size={16} />}
            />
            <CardBody>
              {!canUpload ? (
                <div className="rounded-xl border border-line bg-ink-2/40 p-4 text-[0.78rem] text-muted">
                  This request is {deposit.status}. Proof can no longer be changed.
                </div>
              ) : (
                <form onSubmit={(event) => void submitProof(event)} className="space-y-3">
                  {error && (
                    <div className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-[0.76rem] text-rose">
                      {error}
                    </div>
                  )}
                  {notice && (
                    <div className="rounded-xl border border-teal/30 bg-teal/10 px-3 py-2 text-[0.76rem] text-teal">
                      {notice}
                    </div>
                  )}
                  {deposit.proofFileName && (
                    <p className="inline-flex items-center gap-1.5 text-[0.72rem] text-teal">
                      <Icon name="CheckCircle2" size={13} /> Current file: {deposit.proofFileName}
                    </p>
                  )}

                  <label
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      chooseFile(event.dataTransfer.files?.[0]);
                    }}
                    className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line-2 bg-ink-2/40 px-4 py-7 text-center transition-colors hover:border-brand/50 hover:bg-brand/[0.04]"
                  >
                    <Icon name="Upload" size={22} className="text-brand-soft" />
                    <span className="text-[0.8rem] font-semibold text-white">
                      {file ? file.name : "Choose file or drag & drop"}
                    </span>
                    <span className="text-[0.68rem] text-muted">
                      PNG, JPG, WEBP, GIF or PDF up to 10 MB
                    </span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.gif,.pdf"
                      className="sr-only"
                      onChange={(event) => {
                        chooseFile(event.target.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>

                  <Button
                    type="submit"
                    className="w-full"
                    loading={uploading}
                    disabled={!file || uploading}
                  >
                    <Icon name="Upload" size={14} />
                    {deposit.proofKey ? "Replace payment proof" : "Submit payment proof"}
                  </Button>
                  <p className="text-[0.66rem] leading-relaxed text-muted">
                    Demonstration platform — no real funds are held. Uploading proof
                    does not confirm a transfer or credit your balance.
                  </p>
                </form>
              )}
            </CardBody>
          </Card>

          <div className="flex items-start gap-2 rounded-xl border border-line bg-panel/60 p-3 text-[0.7rem] leading-relaxed text-muted">
            <Icon name="ShieldCheck" size={15} className="mt-0.5 shrink-0 text-teal" />
            <p>
              Past performance is not a reliable indicator of future results.
              This payment page is part of a demonstration platform only.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
