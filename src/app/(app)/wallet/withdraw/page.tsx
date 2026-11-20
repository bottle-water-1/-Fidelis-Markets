import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserWithdrawals } from "@/lib/withdrawals";
import { settleExpiredTrades } from "@/lib/demo-trading";
import { userCashBalanceCents } from "@/lib/ledger";
import {
  completedDemoTradeCount,
  getUserControls,
} from "@/lib/user-controls";
import { WithdrawClient } from "./withdraw-client";

export const metadata: Metadata = { title: "Withdraw funds" };

export default async function WithdrawPage() {
  const user = await requireUser("/wallet/withdraw");
  const db = await getDb();
  await settleExpiredTrades(db, user.id);
  const [withdrawals, balanceCents, controls, completedTrades] = await Promise.all([
    listUserWithdrawals(db, user.id, 30),
    userCashBalanceCents(db, user.id),
    getUserControls(db, user.id),
    completedDemoTradeCount(db, user.id),
  ]);
  return (
    <WithdrawClient
      initialWithdrawals={withdrawals}
      balanceCents={balanceCents}
      withdrawalPaused={controls.upgradePlan}
      withdrawalCodeRequired={controls.withdrawalCodeRequired}
      tradeRequirement={{ required: controls.tradesRequiredForWithdrawal, completed: completedTrades }}
    />
  );
}
