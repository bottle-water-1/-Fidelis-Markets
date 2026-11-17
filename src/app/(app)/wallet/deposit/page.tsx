import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserDeposits } from "@/lib/deposits";
import { DepositClient } from "./deposit-client";

export const metadata: Metadata = { title: "Deposit funds" };

export default async function DepositPage() {
  const user = await requireUser("/wallet/deposit");
  const db = await getDb();
  const deposits = await listUserDeposits(db, user.id, 30);
  return <DepositClient initialDeposits={deposits} />;
}
