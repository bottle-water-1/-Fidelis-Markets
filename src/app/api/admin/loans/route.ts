import { NextResponse, type NextRequest } from "next/server";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { listLoanQueue, loanPortfolioStats } from "@/lib/loans";
import { recordAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const guard = await guardApi("loans.review", request);
  if (!guard.ok) return guard.response;

  try {
    const status = request.nextUrl.searchParams.get("status") ?? "all";
    const limit = intParam(request.nextUrl.searchParams.get("limit"), 100, 200);
    const offset = intParam(request.nextUrl.searchParams.get("offset"), 0, 100_000);
    const all = await listLoanQueue(guard.db, status);
    const loans = all.slice(offset, offset + limit);
    const stats = await loanPortfolioStats(guard.db);

    await recordAudit(guard.db, {
      actorType: "staff",
      actorId: guard.staff.id,
      actorRole: guard.staff.role,
      action: "admin.loans_listed",
      targetType: "loan",
      ip: guard.ip,
      after: { status, limit, offset },
    });

    return NextResponse.json({
      ok: true,
      loans,
      stats,
      total: all.length,
      limit,
      offset,
    });
  } catch (error) {
    return apiError(error);
  }
}
