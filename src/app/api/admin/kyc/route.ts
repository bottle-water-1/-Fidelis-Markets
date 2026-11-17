import { NextResponse } from "next/server";
import { apiError, guardApi, intParam } from "@/lib/admin-api";
import { kycStats, listKycQueue } from "@/lib/kyc";
import { recordAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("kyc.review", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 25, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const status = url.searchParams.get("status")?.trim() || undefined;
    const search = url.searchParams.get("search")?.trim() || undefined;

    const [queue, stats] = await Promise.all([
      listKycQueue(db, { status, search, limit, offset }),
      kycStats(db),
    ]);

    // Document storage keys are internal references; expose only whether a file exists.
    const applications = queue.applications.map((application) => ({
      ...application,
      documents: application.documents.map((document) => {
        const { storageKey, ...safeDocument } = document;
        void storageKey;
        return { ...safeDocument, hasFile: Boolean(storageKey) };
      }),
    }));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.kyc_queue_viewed",
      targetType: "kyc_application",
      ip,
      after: { status: status ?? "all", search: search ?? null, count: applications.length },
    });

    return NextResponse.json({
      ok: true,
      applications,
      total: queue.total,
      stats,
      limit,
      offset,
    });
  } catch (error) {
    return apiError(error);
  }
}
