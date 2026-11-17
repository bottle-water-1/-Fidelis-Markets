import { NextResponse } from "next/server";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { listWithdrawalQueue, withdrawalStats } from "@/lib/withdrawals";
import { recordAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("withdrawals.review", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 25, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const status = url.searchParams.get("status")?.trim() || undefined;
    const search = url.searchParams.get("search")?.trim() || undefined;

    const [queue, stats] = await Promise.all([
      listWithdrawalQueue(db, { status, search, limit, offset }),
      withdrawalStats(db),
    ]);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.withdrawal_queue_viewed",
      targetType: "withdrawal_request",
      ip,
      after: { status: status ?? "all", search: search ?? null, count: queue.requests.length },
    });

    return NextResponse.json({
      ok: true,
      requests: queue.requests,
      total: queue.total,
      stats,
      limit,
      offset,
    });
  } catch (error) {
    return apiError(error);
  }
}
