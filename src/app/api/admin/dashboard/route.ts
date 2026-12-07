import { formatCompactMoney } from "@/lib/utils";
import { NextResponse } from "next/server";
import { desc, sql } from "drizzle-orm";
import { apiError, guardApi } from "@/lib/admin-api";
import { queryRows } from "@/lib/db";
import { listAuditEvents, recordAudit } from "@/lib/audit";
import { kycStats } from "@/lib/kyc";
import { depositStats } from "@/lib/deposits";
import { withdrawalStats } from "@/lib/withdrawals";
import { planPortfolioStats } from "@/lib/plans";

export const runtime = "nodejs";

type DashboardCounts = {
  users: string | number;
  newUsers7d: string | number;
  pendingLoans: string | number;
  openTickets: string | number;
  tradeVolume: string | number;
  netPnl: string | number;
  imbalance: string | number;
};

export async function GET(request: Request) {
  const guard = await guardApi("reports.read", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const weekAgo = new Date(Date.now() - 7 * 86400_000);

    const [counts] = await queryRows<DashboardCounts>(db, sql`
      select
        (select count(*)::int from users) as "users",
        (select count(*)::int from users where created_at >= ${weekAgo}) as "newUsers7d",
        (select count(*)::int from loan_applications where status = 'pending') as "pendingLoans",
        (select count(*)::int from support_tickets where status in ('open', 'pending')) as "openTickets",
        (select coalesce(sum(amount_cents), 0) from demo_trades) as "tradeVolume",
        (select coalesce(sum(profit_cents), 0) from demo_trades) as "netPnl",
        (select coalesce(sum(case when direction = 'credit' then amount_cents else -amount_cents end), 0) from ledger_entries) as "imbalance"
    `);

    const [kyc, deposits, withdrawals, plans] = await Promise.all([
      kycStats(db),
      depositStats(db),
      withdrawalStats(db),
      planPortfolioStats(db),
    ]);

    const users7d = Number(counts?.newUsers7d ?? 0);
    const kycBacklog = kyc.pending;
    const pendingDeposits = deposits.pending;
    const pendingWithdrawals = withdrawals.pending + withdrawals.awaitingCode;
    const tradeVolumeCents = Number(counts?.tradeVolume ?? 0);
    const netPnlCents = Number(counts?.netPnl ?? 0);
    const pendingLoans = Number(counts?.pendingLoans ?? 0);
    const openTickets = Number(counts?.openTickets ?? 0);
    const ledgerImbalanceCents = Number(counts?.imbalance ?? 0);

    const alerts: string[] = [];
    if (ledgerImbalanceCents !== 0) {
      alerts.push(`Ledger imbalance detected: ${ledgerImbalanceCents} cents. Review ledger entries.`);
    }
    if (kycBacklog > 0) alerts.push(`${kycBacklog} identity verification request(s) awaiting review.`);
    if (pendingDeposits > 0) alerts.push(`${pendingDeposits} deposit request(s) awaiting review.`);
    if (pendingWithdrawals > 0) alerts.push(`${pendingWithdrawals} withdrawal request(s) awaiting review.`);
    if (pendingLoans > 0) alerts.push(`${pendingLoans} loan application(s) awaiting review.`);
    if (openTickets > 0) alerts.push(`${openTickets} support ticket(s) are open or pending.`);
    if (users7d > 100) alerts.push(`Unusual signup volume: ${users7d} new users in the last 7 days.`);

    const recentAudit = await listAuditEvents(db, { limit: 10 });

    const systemStats = [
      { label: "Total users", value: Number(counts?.users ?? 0).toLocaleString(), sub: `${users7d.toLocaleString()} joined in last 7 days`, tone: "default" as const },
      { label: "KYC pending", value: kycBacklog.toLocaleString(), sub: "Awaiting review", tone: kycBacklog > 0 ? ("gold" as const) : ("up" as const) },
      { label: "Pending deposits", value: pendingDeposits.toLocaleString(), sub: "Funding requests", tone: pendingDeposits > 0 ? ("gold" as const) : ("default" as const) },
      { label: "Pending withdrawals", value: pendingWithdrawals.toLocaleString(), sub: "Payout requests", tone: pendingWithdrawals > 0 ? ("gold" as const) : ("default" as const) },
      { label: "Active plans", value: plans.active.toLocaleString(), sub: "Client plan subscriptions", tone: "up" as const },
      { label: "Open tickets", value: openTickets.toLocaleString(), sub: `${pendingLoans.toLocaleString()} pending loan applications`, tone: openTickets > 0 ? ("gold" as const) : ("default" as const) },
      { label: "Trade volume", value: formatCompactMoney(tradeVolumeCents), sub: `Net P&L ${formatCompactMoney(netPnlCents)}`, tone: netPnlCents >= 0 ? ("up" as const) : ("down" as const) },
      { label: "Ledger integrity", value: ledgerImbalanceCents === 0 ? "Balanced" : formatCompactMoney(ledgerImbalanceCents), sub: ledgerImbalanceCents === 0 ? "Double-entry invariant holds" : "Review required", tone: ledgerImbalanceCents === 0 ? ("up" as const) : ("down" as const) },
    ];

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.dashboard_viewed",
      targetType: "dashboard",
      ip,
      after: {
        kycBacklog,
        pendingDeposits,
        pendingWithdrawals,
        openTickets,
        ledgerImbalanceCents,
      },
    });

    return NextResponse.json({
      ok: true,
      kpis: {
        users: Number(counts?.users ?? 0),
        newUsers7d: users7d,
        kycBacklog,
        pendingDeposits,
        pendingWithdrawals,
        tradeVolumeCents,
        netPnlCents,
        activePlans: plans.active,
        pendingLoans,
        openTickets,
        ledgerImbalanceCents,
      },
      alerts,
      recentAudit,
      systemStats,
    });
  } catch (error) {
    return apiError(error);
  }
}
