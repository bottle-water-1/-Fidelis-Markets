import { NextResponse } from "next/server";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { depositStats, listDepositQueue } from "@/lib/deposits";
import { recordAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("deposits.review", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 25, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const status = url.searchParams.get("status")?.trim() || undefined;
    const search = url.searchParams.get("search")?.trim() || undefined;

    const [queue, stats] = await Promise.all([
      listDepositQueue(db, { status, search, limit, offset }),
      depositStats(db),
    ]);

    // Proof storage keys are internal; the file name remains visible to reviewers.
    const requests = queue.requests.map(({ proofKey, ...request_ }) => {
      void proofKey;
      return { ...request_, hasProof: Boolean(proofKey) };
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.deposit_queue_viewed",
      targetType: "deposit_request",
      ip,
      after: { status: status ?? "all", search: search ?? null, count: requests.length },
    });

    return NextResponse.json({
      ok: true,
      requests,
      total: queue.total,
      stats,
      limit,
      offset,
    });
  } catch (error) {
    return apiError(error);
  }
}
