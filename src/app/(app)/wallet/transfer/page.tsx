import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserTransfers } from "@/lib/transfers";
import { userCashBalanceCents } from "@/lib/ledger";
import { TransferClient } from "./transfer-client";

export const metadata: Metadata = { title: "Internal transfer" };

export default async function TransferPage() {
  const user = await requireUser("/wallet/transfer");
  const db = await getDb();
  const [transfers, balanceCents] = await Promise.all([
    listUserTransfers(db, user.id, 30),
    userCashBalanceCents(db, user.id),
  ]);
  return <TransferClient userId={user.id} initialTransfers={transfers} balanceCents={balanceCents} />;
}
