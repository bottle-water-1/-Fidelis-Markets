import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { providers } from "@/lib/providers";
import { ConnectWalletClient } from "./connect-wallet-client";

export const metadata: Metadata = { title: "Connect wallet" };

export default async function ConnectWalletPage() {
  await requireUser("/wallet/connect");
  const wallets = providers().wallet.supportedWallets();
  return <ConnectWalletClient wallets={wallets} />;
}
