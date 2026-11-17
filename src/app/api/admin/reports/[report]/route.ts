import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { apiError, csvResponse, guardApi } from "@/lib/admin-api";
import { queryRows } from "@/lib/db";
import { listAuditEvents, recordAudit } from "@/lib/audit";
import { referralTier } from "@/lib/referrals";
import { firstIssue } from "@/lib/validation";
import { reportQuerySchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

type Context = { params: Promise<{ report: string }> };

type Row = Record<string, unknown>;

const REPORTS = new Set([
  "overview",
  "deposits",
  "withdrawals",
  "kyc",
  "plans",
  "loans",
  "referrals",
  "audit",
]);

type GenericRow = Record<string, unknown>;

export async function GET(request: Request, context: Context) {
  const guard = await guardApi("reports.read", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;
  const { report } = await context.params;

  if (!REPORTS.has(report)) {
    return NextResponse.json({ ok: false, error: "Unknown report." }, { status: 404 });
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "json";
  if (format !== "json" && format !== "csv") {
    return NextResponse.json(
      { ok: false, error: "format must be json or csv." },
      { status: 400 },
    );
  }

  const parsedQuery = reportQuerySchema.safeParse({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    type: url.searchParams.get("type") ?? undefined,
  });
  if (!parsedQuery.success) {
    return NextResponse.json({ ok: false, error: firstIssue(parsedQuery.error) }, { status: 400 });
  }
  const { from, to, type } = parsedQuery.data;

  const today = new Date().toISOString().slice(0, 10);
  const fromDay = from ?? new Date(Date.now() - 29 * 86400_000).toISOString().slice(0, 10);
  const toDay = to ?? today;
  const fromDate = new Date(`${fromDay}T00:00:00.000Z`);
  const toDate = new Date(`${toDay}T23:59:59.999Z`);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    return NextResponse.json({ ok: false, error: "Invalid date range." }, { status: 400 });
  }

  try {
    let rows: Row[] = [];

    switch (report) {
      case "overview": {
        const [result] = await queryRows<GenericRow>(db, sql`
          select
            (select count(*)::int from users where created_at between ${fromDate} and ${toDate}) as new_users,
            (select coalesce(sum(amount_cents), 0) from deposit_requests where status = 'approved' and created_at between ${fromDate} and ${toDate}) as approved_deposits_cents,
            (select coalesce(sum(amount_cents), 0) from withdrawal_requests where status = 'approved' and created_at between ${fromDate} and ${toDate}) as approved_withdrawals_cents,
            (select count(*)::int from kyc_applications where status = 'approved' and decided_at between ${fromDate} and ${toDate}) as kyc_approved,
            (select count(*)::int from kyc_applications where status = 'rejected' and decided_at between ${fromDate} and ${toDate}) as kyc_rejected,
            (select count(*)::int from plan_subscriptions where started_at between ${fromDate} and ${toDate}) as plan_subscriptions,
            (select coalesce(sum(principal_cents), 0) from plan_subscriptions where started_at between ${fromDate} and ${toDate}) as plan_principal_cents,
            (select count(*)::int from loan_applications where status = 'disbursed' and created_at between ${fromDate} and ${toDate}) as loans_disbursed,
            (select coalesce(sum(amount_cents), 0) from loan_applications where status = 'disbursed' and created_at between ${fromDate} and ${toDate}) as loans_principal_cents,
            (select count(*)::int from demo_trades where opened_at between ${fromDate} and ${toDate}) as demo_trades,
            (select coalesce(sum(amount_cents), 0) from demo_trades where opened_at between ${fromDate} and ${toDate}) as demo_trade_volume_cents,
            (select count(*)::int from support_tickets where created_at between ${fromDate} and ${toDate}) as support_tickets,
            (select count(*)::int from audit_events where created_at between ${fromDate} and ${toDate}) as audit_events
        `);
        rows = Object.entries(result ?? {}).map(([metric, value]) => ({
          metric,
          value: Number(value ?? 0),
        }));
        break;
      }
      case "deposits": {
        const result = await queryRows<GenericRow>(db, sql`
          select
            to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as day,
            status,
            count(*)::int as count,
            coalesce(sum(amount_cents), 0) as amount_cents
          from deposit_requests
          where created_at between ${fromDate} and ${toDate}
          group by 1, 2
          order by 1 desc, 2
        `);
        rows = result.map((row) => ({
          day: row.day,
          status: row.status,
          count: Number(row.count ?? 0),
          amountCents: Number(row.amount_cents ?? 0),
        }));
        break;
      }
      case "withdrawals": {
        const result = await queryRows<GenericRow>(db, sql`
          select
            to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as day,
            status,
            count(*)::int as count,
            coalesce(sum(amount_cents), 0) as amount_cents,
            coalesce(sum(fee_cents), 0) as fee_cents,
            coalesce(sum(net_cents), 0) as net_cents
          from withdrawal_requests
          where created_at between ${fromDate} and ${toDate}
          group by 1, 2
          order by 1 desc, 2
        `);
        rows = result.map((row) => ({
          day: row.day,
          status: row.status,
          count: Number(row.count ?? 0),
          amountCents: Number(row.amount_cents ?? 0),
          feeCents: Number(row.fee_cents ?? 0),
          netCents: Number(row.net_cents ?? 0),
        }));
        break;
      }
      case "kyc": {
        const result = await queryRows<GenericRow>(db, sql`
          select
            to_char(coalesce(submitted_at, created_at) at time zone 'UTC', 'YYYY-MM-DD') as day,
            status,
            count(*)::int as count
          from kyc_applications
          where coalesce(submitted_at, created_at) between ${fromDate} and ${toDate}
          group by 1, 2
          order by 1 desc, 2
        `);
        rows = result.map((row) => ({
          day: row.day,
          status: row.status,
          count: Number(row.count ?? 0),
        }));
        break;
      }
      case "plans": {
        const result = await queryRows<GenericRow>(db, sql`
          select
            p.category as category,
            count(s.id)::int as subscriptions,
            coalesce(sum(s.principal_cents), 0) as principal_cents,
            coalesce(sum(s.expected_return_cents) filter (where s.status = 'active'), 0) as liabilities_cents,
            coalesce(sum(s.principal_cents) filter (where s.status = 'active'), 0) as locked_principal_cents
          from plans p
          left join plan_subscriptions s
            on s.plan_id = p.id and s.started_at between ${fromDate} and ${toDate}
          group by p.category
          order by p.category
        `);
        rows = result.map((row) => ({
          category: row.category,
          subscriptions: Number(row.subscriptions ?? 0),
          principalCents: Number(row.principal_cents ?? 0),
          liabilitiesCents: Number(row.liabilities_cents ?? 0),
          lockedPrincipalCents: Number(row.locked_principal_cents ?? 0),
        }));
        break;
      }
      case "loans": {
        const result = await queryRows<GenericRow>(db, sql`
          select
            l.status as status,
            count(*)::int as applications,
            coalesce(sum(l.amount_cents), 0) as principal_cents,
            coalesce((
              select sum(r.amount_cents)
              from loan_repayments r
              where r.loan_id = l.id and r.status <> 'paid'
            ), 0) as outstanding_cents
          from loan_applications l
          where l.created_at between ${fromDate} and ${toDate}
          group by l.status
          order by l.status
        `);
        rows = result.map((row) => ({
          status: row.status,
          applications: Number(row.applications ?? 0),
          principalCents: Number(row.principal_cents ?? 0),
          outstandingCents: Number(row.outstanding_cents ?? 0),
        }));
        break;
      }
      case "referrals": {
        const result = await queryRows<GenericRow>(db, sql`
          select
            r.referrer_id as "referrerId",
            count(distinct r.id)::int as "referralCount",
            coalesce(sum(e.amount_cents), 0) as "earningsCents"
          from referrals r
          left join referral_events e
            on e.referral_id = r.id and e.created_at between ${fromDate} and ${toDate}
          where r.created_at between ${fromDate} and ${toDate}
          group by r.referrer_id
        `);
        const buckets = new Map<string, Row>();
        for (const row of result) {
          const count = Number(row.referralCount ?? 0);
          const tier = referralTier(count);
          const bucket = buckets.get(tier.name) ?? {
            tier: tier.name,
            rate: tier.rate,
            referrers: 0,
            referrals: 0,
            earningsCents: 0,
          };
          bucket.referrers = Number(bucket.referrers) + 1;
          bucket.referrals = Number(bucket.referrals) + count;
          bucket.earningsCents = Number(bucket.earningsCents) + Number(row.earningsCents ?? 0);
          buckets.set(tier.name, bucket);
        }
        rows = [...buckets.values()].sort((a, b) => Number(a.rate) - Number(b.rate));
        break;
      }
      case "audit": {
        if (!from && !to && !type) {
          const events = await listAuditEvents(db, { limit: 200 });
          rows = events.map((event) => ({
            id: event.id,
            createdAt: event.createdAt,
            actorEmail: event.actorEmail,
            actorRole: event.actorRole,
            action: event.action,
            targetType: event.targetType,
            targetId: event.targetId,
            ip: event.ip,
          }));
        } else {
          const actionFilter = type ? sql`and action = ${type}` : sql``;
          const result = await queryRows<GenericRow>(db, sql`
            select
              id,
              created_at as "createdAt",
              actor_email as "actorEmail",
              actor_role as "actorRole",
              action,
              target_type as "targetType",
              target_id as "targetId",
              ip
            from audit_events
            where created_at between ${fromDate} and ${toDate}
              ${actionFilter}
            order by created_at desc
            limit 200
          `);
          rows = result.map((row) => ({
            id: row.id,
            createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
            actorEmail: row.actorEmail,
            actorRole: row.actorRole,
            action: row.action,
            targetType: row.targetType,
            targetId: row.targetId,
            ip: row.ip,
          }));
        }
        break;
      }
    }

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.report_generated",
      targetType: "report",
      targetId: report,
      ip,
      after: { from: fromDay, to: toDay, format, type: type ?? null, rows: rows.length },
    });

    if (format === "csv") return csvResponse(rows, `${report}.csv`);
    return NextResponse.json({ ok: true, report, from: fromDay, to: toDay, rows });
  } catch (error) {
    return apiError(error);
  }
}
