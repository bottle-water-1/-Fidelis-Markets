import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { withTiming } from "@/lib/logger";
import {
  accountBalanceCents,
  ensureUserAccount,
  listUserTransactions,
  userCashBalanceCents,
} from "@/lib/ledger";
import { kycStatusForUser } from "@/lib/kyc";
import { listNotifications, unreadNotificationCount } from "@/lib/notifications";
import { getQuotes } from "@/lib/market";
import { getReferralSummary } from "@/lib/referrals";
import { listUserDeposits } from "@/lib/deposits";
import { listUserWithdrawals } from "@/lib/withdrawals";
import { listUserTransfers } from "@/lib/transfers";
import { demoStats, listDemoTrades } from "@/lib/demo-trading";
import { listPlans, listUserPlanSubscriptions } from "@/lib/plans";
import { findUserById } from "@/lib/users";

export const runtime = "nodejs";

const LEDGER_MONEY_TYPES = new Set([
  "deposit",
  "withdrawal",
  "withdrawal_hold",
  "withdrawal_refund",
]);

function humanize(type: string): string {
  return type.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  try {
    const payload = await withTiming("dashboard.summary", { userId: user.id }, async () => {
      const db = await getDb();
      const origin = new URL(request.url).origin;

      const [
        balanceCents,
        bonusCents,
        kycStatus,
        unread,
        recentNotifications,
        deposits,
        withdrawals,
        transfers,
        ledgerRows,
        trades,
        stats,
        referralSummary,
        profile,
        plans,
        subscriptions,
      ] = await Promise.all([
        userCashBalanceCents(db, user.id),
        ensureUserAccount(db, user.id, "bonus").then((id) => accountBalanceCents(db, id)),
        kycStatusForUser(db, user.id),
        unreadNotificationCount(db, user.id),
        listNotifications(db, user.id, 5),
        listUserDeposits(db, user.id, 200),
        listUserWithdrawals(db, user.id, 200),
        listUserTransfers(db, user.id, 200),
        listUserTransactions(db, user.id, 200),
        listDemoTrades(db, user.id, 5),
        demoStats(db, user.id),
        getReferralSummary(db, user.id),
        findUserById(db, user.id),
        listPlans(db, { activeOnly: true }),
        listUserPlanSubscriptions(db, user.id),
      ]);

      const depositCents = deposits
        .filter((item) => item.status === "approved")
        .reduce((sum, item) => sum + item.amountCents, 0);
      const withdrawalCents = withdrawals
        .filter((item) => item.status === "approved")
        .reduce((sum, item) => sum + item.amountCents, 0);

      const recentActivity = [
        ...deposits.slice(0, 5).map((item) => ({
          id: item.id,
          kind: "deposit",
          label: "Deposit received",
          amountCents: item.amountCents,
          status: item.status,
          createdAt: item.createdAt,
          reference: item.reference,
        })),
        ...withdrawals.slice(0, 5).map((item) => ({
          id: item.id,
          kind: "withdrawal",
          label: "Withdrawal requested",
          amountCents: -item.amountCents,
          status: item.status,
          createdAt: item.createdAt,
          reference: item.reference,
        })),
        ...transfers.slice(0, 5).map((item) => {
          const sent = item.fromUserId === user.id;
          return {
            id: item.id,
            kind: "transfer",
            label: sent ? "Internal transfer sent" : "Internal transfer received",
            amountCents: sent ? -item.amountCents : item.amountCents,
            status: item.status,
            createdAt: item.createdAt,
            reference: item.reference,
          };
        }),
        ...ledgerRows
          .filter((item) => !LEDGER_MONEY_TYPES.has(item.type))
          .slice(0, 5)
          .map((item) => ({
            id: item.id,
            kind: "ledger",
            label: item.memo?.trim() || humanize(item.type),
            amountCents: item.amountCents,
            status: "completed",
            createdAt: item.createdAt,
            reference: item.reference ?? item.id,
          })),
      ]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6);

      const referralCode = profile?.referralId;
      const referralLink = referralCode
        ? `${origin}/register?ref=${encodeURIComponent(referralCode)}`
        : `${origin}/register`;

      return {
        ok: true as const,
        balanceCents,
        totals: {
          profitCents: stats.pnlCents,
          depositCents,
          withdrawalCents,
          bonusCents,
          availableCents: balanceCents,
        },
        kycStatus,
        plans,
        subscriptions,
        notifications: { unread, recent: recentNotifications },
        quotes: getQuotes(["BTC", "ETH", "EURUSD", "GBPUSD", "AAPL", "TSLA"]),
        recentActivity,
        recentTrades: trades,
        referral: {
          link: referralLink,
          count: referralSummary.totalReferrals,
          earningsCents: referralSummary.totalEarningsCents,
          tier: referralSummary.tier,
        },
      };
    });

    return NextResponse.json(payload);
  } catch (error) {
    console.error("dashboard summary failed", error);
    return NextResponse.json({ error: "Could not load your dashboard." }, { status: 500 });
  }
}
