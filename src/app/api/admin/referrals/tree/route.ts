import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { queryRows } from "@/lib/db";
import { referralTier } from "@/lib/referrals";
import { recordAudit } from "@/lib/audit";

export const runtime = "nodejs";

type SummaryRow = {
  referrers: string | number;
  referrals: string | number;
  earnings: string | number;
  events: string | number;
};

type TreeRow = {
  referrerId: string;
  email: string | null;
  displayName: string | null;
  referralCount: string | number;
  earningsCents: string | number;
};

export async function GET(request: Request) {
  const guard = await guardApi("referrals.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 50, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);

    const [summaryRows, rows] = await Promise.all([
      queryRows<SummaryRow>(db, sql`
        select
          (select count(distinct referrer_id)::int from referrals) as referrers,
          (select count(*)::int from referrals) as referrals,
          (select coalesce(sum(amount_cents), 0) from referral_events) as earnings,
          (select count(*)::int from referral_events) as events
      `),
      queryRows<TreeRow>(db, sql`
        select
          r.referrer_id as "referrerId",
          u.email as email,
          p.display_name as "displayName",
          count(distinct r.id)::int as "referralCount",
          coalesce(sum(e.amount_cents), 0) as "earningsCents"
        from referrals r
        inner join users u on u.id = r.referrer_id
        left join user_profiles p on p.user_id = r.referrer_id
        left join referral_events e on e.referral_id = r.id
        group by r.referrer_id, u.email, p.display_name
        order by "referralCount" desc, u.email asc
        limit ${limit} offset ${offset}
      `),
    ]);

    const summaryRow = summaryRows[0];
    const summary = {
      referrers: Number(summaryRow?.referrers ?? 0),
      totalReferrals: Number(summaryRow?.referrals ?? 0),
      totalEarningsCents: Number(summaryRow?.earnings ?? 0),
      totalEvents: Number(summaryRow?.events ?? 0),
    };

    const treeRows = rows.map((row) => {
      const count = Number(row.referralCount ?? 0);
      return {
        referrerId: row.referrerId,
        email: row.email,
        displayName: row.displayName ?? row.email ?? "Unknown",
        referralCount: count,
        earningsCents: Number(row.earningsCents ?? 0),
        tier: referralTier(count).name,
        rate: referralTier(count).rate,
      };
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.referral_tree_viewed",
      targetType: "referral",
      ip,
      after: { limit, offset, rows: treeRows.length },
    });

    return NextResponse.json({ ok: true, summary, rows: treeRows, limit, offset });
  } catch (error) {
    return apiError(error);
  }
}
