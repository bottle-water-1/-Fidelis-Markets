import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserWithdrawals } from "@/lib/withdrawals";
import { userCashBalanceCents } from "@/lib/ledger";
import { WithdrawClient } from "./withdraw-client";

export const metadata: Metadata = { title: "Withdraw funds" };

export default async function WithdrawPage() {
  const user = await requireUser("/wallet/withdraw");
  const db = await getDb();
  const [withdrawals, balanceCents] = await Promise.all([
    listUserWithdrawals(db, user.id, 30),
    userCashBalanceCents(db, user.id),
  ]);
  return <WithdrawClient initialWithdrawals={withdrawals} balanceCents={balanceCents} />;
}
