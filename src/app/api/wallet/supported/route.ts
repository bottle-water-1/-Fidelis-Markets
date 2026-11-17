import { NextResponse } from "next/server";
import { providers } from "@/lib/providers";
import { DEPOSIT_METHODS, DEPOSIT_METHOD_LABELS } from "@/lib/deposits";

export const runtime = "nodejs";

export async function GET() {
  const wallets = providers().wallet.supportedWallets();
  const paymentMethods = DEPOSIT_METHODS.map((id) => ({ id, label: DEPOSIT_METHOD_LABELS[id] }));
  return NextResponse.json({ ok: true, wallets, paymentMethods });
}
