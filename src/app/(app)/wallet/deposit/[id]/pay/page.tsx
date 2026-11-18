import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { activeWalletForMethod, getDepositWallets } from "@/lib/deposit-wallets";
import { getDepositRequest } from "@/lib/deposits";
import { DepositPaymentClient } from "./deposit-payment-client";

export const metadata: Metadata = { title: "Complete your deposit" };

export default async function DepositPaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser(`/wallet/deposit/${id}/pay`);
  const db = await getDb();

  const deposit = await getDepositRequest(db, id);
  if (!deposit || deposit.userId !== user.id) notFound();

  const wallets = await getDepositWallets(db);
  const wallet = activeWalletForMethod(wallets, deposit.method);
  const qrDataUrl = wallet
    ? await QRCode.toDataURL(wallet.address, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 240,
        color: { dark: "#050a13", light: "#ffffff" },
      })
    : null;

  return <DepositPaymentClient deposit={deposit} wallet={wallet} qrDataUrl={qrDataUrl} />;
}
