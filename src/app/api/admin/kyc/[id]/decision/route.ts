import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { parseJson, reviewDecisionSchema } from "@/lib/validation";
import { KycError, getKycApplication, reviewKycApplication } from "@/lib/kyc";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardApi("kyc.review", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, reviewDecisionSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const before = await getKycApplication(db, id);
    const application = await reviewKycApplication(db, {
      applicationId: id,
      decision: parsed.data.decision,
      reason: parsed.data.reason || null,
      reviewerId: staff.id,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: `kyc.${parsed.data.decision}`,
      targetType: "kyc_application",
      targetId: id,
      ip,
      before: before ? { status: before.status } : undefined,
      after: { status: application.status, reason: application.decisionReason },
    });

    return NextResponse.json({ ok: true, application });
  } catch (error) {
    if (error instanceof KycError) {
      const status = error.code === "not_found" ? 404 : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    return apiError(error);
  }
}
