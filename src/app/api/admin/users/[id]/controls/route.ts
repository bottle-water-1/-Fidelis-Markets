import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { SecurityError } from "@/lib/hardening";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";
import { getUserControls, updateUserControls } from "@/lib/user-controls";
import { parseJson } from "@/lib/validation";
import { userControlsUpdateSchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { db } = guard;
  const { id } = await context.params;

  try {
    if (!(await findUserById(db, id))) throw new SecurityError("not_found", "User not found.");
    const controls = await getUserControls(db, id);
    return NextResponse.json({ ok: true, controls });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, userControlsUpdateSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.data;
  if (Object.keys(input).length === 0) {
    return NextResponse.json({ error: "Provide at least one control to update." }, { status: 400 });
  }

  try {
    const user = await findUserById(db, id);
    if (!user) throw new SecurityError("not_found", "User not found.");

    const before = await getUserControls(db, id);
    const controls = await updateUserControls(db, id, input, staff.id);

    const changed: string[] = [];
    if (input.upgradeSignal !== undefined && input.upgradeSignal !== before.upgradeSignal) {
      changed.push(input.upgradeSignal ? "upgrade signal notice on" : "upgrade signal notice off");
    }
    if (input.upgradePlan !== undefined && input.upgradePlan !== before.upgradePlan) {
      changed.push(input.upgradePlan ? "upgrade plan notice on" : "upgrade plan notice off");
    }
    if (input.signalStrength !== undefined && input.signalStrength !== before.signalStrength) {
      changed.push(
        input.signalStrength === 0 ? "signal strength removed" : `signal strength ${input.signalStrength}%`,
      );
    }
    if (
      input.tradesRequiredForWithdrawal !== undefined &&
      input.tradesRequiredForWithdrawal !== before.tradesRequiredForWithdrawal
    ) {
      changed.push(`withdrawal trade requirement ${input.tradesRequiredForWithdrawal}`);
    }
    if (input.withdrawalCode !== undefined) {
      changed.push(
        input.withdrawalCode ? "withdrawal code set" : "withdrawal code cleared",
      );
    }

    await notify(db, {
      userId: id,
      type: "security",
      title: "Account controls updated",
      body: changed.length
        ? `An administrator updated these account controls: ${changed.join(", ")}.`
        : "An administrator updated your account controls.",
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.user_controls_updated",
      targetType: "user",
      targetId: id,
      ip,
      before: {
        upgradeSignal: before.upgradeSignal,
        upgradePlan: before.upgradePlan,
        signalStrength: before.signalStrength,
        tradesRequiredForWithdrawal: before.tradesRequiredForWithdrawal,
        withdrawalCodeRequired: before.withdrawalCodeRequired,
      },
      after: {
        upgradeSignal: controls.upgradeSignal,
        upgradePlan: controls.upgradePlan,
        signalStrength: controls.signalStrength,
        tradesRequiredForWithdrawal: controls.tradesRequiredForWithdrawal,
        withdrawalCodeRequired: controls.withdrawalCodeRequired,
        withdrawalCodeChanged: input.withdrawalCode !== undefined,
      },
    });

    return NextResponse.json({ ok: true, controls });
  } catch (error) {
    return apiError(error);
  }
}
