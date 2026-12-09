import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { parseJson, reviewDecisionSchema } from "@/lib/validation";
import { KycError, getKycApplication, reviewKycApplication } from "@/lib/kyc";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";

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

    try {
      const user = await findUserById(db, application.userId);
      if (user?.email) {
        const approved = parsed.data.decision === "approved";
        await notify(db, {
          userId: application.userId,
          type: "kyc",
          title: approved ? "Identity verification approved" : "Identity verification update",
          body: approved
            ? "Your identity verification was approved."
            : `Your identity verification was not approved.${parsed.data.reason ? " Reason: " + parsed.data.reason : ""}`,
        }, {
          email: {
            to: user.email,
            subject: approved ? "KYC approved" : "KYC update",
            text: approved
              ? "Your identity verification has been approved. You can now continue using Fidelis Markets features that require verification."
              : `Your identity verification was not approved.${parsed.data.reason ? "\n\nReason: " + parsed.data.reason : ""}\n\nYou can review your submission and resubmit the required documents.`,
          },
        });
      }
    } catch {
      // best-effort
    }

    return NextResponse.json({ ok: true, application });
  } catch (error) {
    if (error instanceof KycError) {
      const status = error.code === "not_found" ? 404 : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    return apiError(error);
  }
}
